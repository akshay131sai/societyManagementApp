<#
.SYNOPSIS
  Exports NestFlow central + all tenant PostgreSQL databases into database/sync/dumps/
  so teammates can pull the branch and restore the exact same local database.

.EXAMPLE
  .\database\sync\export.ps1
#>
param(
  [string]$Container = "nestflow-postgres",
  [string]$User = "nestflow",
  [string]$CentralDb = "nestflow_platform"
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DumpDir = Join-Path $ScriptDir "dumps"
New-Item -ItemType Directory -Force -Path $DumpDir | Out-Null

Write-Host "Checking container '$Container'..."
$running = docker inspect -f "{{.State.Running}}" $Container 2>$null
if ($running -ne "true") {
  throw "Container '$Container' is not running. Start Docker Compose first."
}

# Remove stale SQL dumps so dropped societies don't linger in git.
Get-ChildItem -Path $DumpDir -Filter "*.sql" -ErrorAction SilentlyContinue | Remove-Item -Force

# Discover central DB + all nestflow_society_* tenant DBs.
$dbListRaw = docker exec $Container psql -U $User -d $CentralDb -t -A -c "SELECT datname FROM pg_database WHERE datistemplate = false AND (datname = '$CentralDb' OR datname LIKE 'nestflow_society_%') ORDER BY CASE WHEN datname = '$CentralDb' THEN 0 ELSE 1 END, datname;"
$databases = $dbListRaw | Where-Object { $_ -and $_.Trim() -ne "" } | ForEach-Object { $_.Trim() }

if (-not $databases -or $databases.Count -eq 0) {
  throw "No NestFlow databases found in container '$Container'."
}

$manifestDbs = @()

foreach ($db in $databases) {
  $outFile = Join-Path $DumpDir "$db.sql"
  Write-Host "Exporting $db -> database/sync/dumps/$db.sql ..."

  $excludeArgs = @()
  if ($db -eq $CentralDb) {
    # Ephemeral login tokens should never be committed.
    $excludeArgs += "--exclude-table-data=public.refresh_tokens"
  } else {
    # Device push tokens are machine-specific and should never be committed.
    $excludeArgs += "--exclude-table-data=public.push_tokens"
  }

  $containerTmp = "/tmp/$db.sql"
  $dumpArgs = @(
    "exec", $Container, "pg_dump",
    "-U", $User,
    "-d", $db,
    "--clean", "--if-exists", "--no-owner", "--no-privileges",
    "--encoding=UTF8",
    "-f", $containerTmp
  ) + $excludeArgs

  & docker @dumpArgs
  if ($LASTEXITCODE -ne 0) {
    throw "pg_dump failed for database '$db'."
  }
  docker cp "${Container}:${containerTmp}" $outFile | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw "docker cp failed for database '$db'."
  }
  docker exec $Container rm -f $containerTmp | Out-Null

  $alembicVer = (docker exec $Container psql -U $User -d $db -t -A -c "SELECT version_num FROM alembic_version LIMIT 1;" 2>$null).Trim()
  $sizeBytes = (Get-Item $outFile).Length
  $manifestDbs += [ordered]@{
    name = $db
    file = "$db.sql"
    is_central = ($db -eq $CentralDb)
    alembic_version = $alembicVer
    bytes = $sizeBytes
  }
}

$manifest = [ordered]@{
  exported_at = (Get-Date).ToUniversalTime().ToString("o")
  central_db = $CentralDb
  databases = $manifestDbs
}

$manifestPath = Join-Path $DumpDir "manifest.json"
$manifestJson = $manifest | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($manifestPath, $manifestJson, [System.Text.UTF8Encoding]::new($false))

Write-Host "`nDone! Exported $($databases.Count) database(s) to database/sync/dumps/."
Write-Host "Commit database/sync/ and push your branch so teammates can run .\database\sync\import.ps1"
