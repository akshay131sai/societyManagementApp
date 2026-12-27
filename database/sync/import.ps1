<#
.SYNOPSIS
  Restores NestFlow central + all tenant PostgreSQL databases from database/sync/dumps/
  and runs Alembic migrations so your local database matches this branch completely.

.EXAMPLE
  .\database\sync\import.ps1
  .\database\sync\import.ps1 -SkipAlembic
#>
param(
  [string]$Container = "nestflow-postgres",
  [string]$User = "nestflow",
  [string]$CentralDb = "nestflow_platform",
  [switch]$SkipAlembic
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Resolve-Path (Join-Path $ScriptDir "..\..")
$DumpDir = Join-Path $ScriptDir "dumps"
$ManifestPath = Join-Path $DumpDir "manifest.json"

Write-Host "Checking container '$Container'..."
$running = docker inspect -f "{{.State.Running}}" $Container 2>$null
if ($running -ne "true") {
  throw "Container '$Container' is not running. Start it with: docker compose -f infrastructure/docker-compose.yml up -d"
}

if (-not (Test-Path $DumpDir)) {
  throw "Dump directory '$DumpDir' not found."
}

$entries = @()
if (Test-Path $ManifestPath) {
  $manifest = Get-Content -Raw -Path $ManifestPath | ConvertFrom-Json
  $entries = $manifest.databases
} else {
  $sqlFiles = Get-ChildItem -Path $DumpDir -Filter "*.sql" | Sort-Object Name
  foreach ($f in $sqlFiles) {
    $name = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $entries += [pscustomobject]@{
      name = $name
      file = $f.Name
      is_central = ($name -eq $CentralDb)
    }
  }
}

if (-not $entries -or $entries.Count -eq 0) {
  throw "No SQL dump files found in '$DumpDir'."
}

foreach ($entry in $entries) {
  $db = $entry.name
  $sqlPath = Join-Path $DumpDir $entry.file
  if (-not (Test-Path $sqlPath)) {
    throw "Missing dump file: $sqlPath"
  }

  # Create the database if it doesn't exist yet.
  $exists = (docker exec $Container psql -U $User -d postgres -t -A -c "SELECT 1 FROM pg_database WHERE datname = '$db';" 2>$null).Trim()
  if ($exists -ne "1") {
    Write-Host "Creating database '$db'..."
    docker exec $Container psql -U $User -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE `"$db`" OWNER `"$User`";" | Out-Null
  }

  # Terminate idle/open app connections so --clean DROP works smoothly.
  docker exec $Container psql -U $User -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$db' AND pid <> pg_backend_pid();" | Out-Null

  Write-Host "Restoring $db from database/sync/dumps/$($entry.file) ..."
  $containerTmp = "/tmp/restore_$db.sql"
  docker cp $sqlPath "${Container}:${containerTmp}" | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw "docker cp failed for '$sqlPath'."
  }
  docker exec $Container psql -U $User -d $db -v ON_ERROR_STOP=1 -f $containerTmp | Out-Null
  $restoreExit = $LASTEXITCODE
  docker exec $Container rm -f $containerTmp | Out-Null
  if ($restoreExit -ne 0) {
    throw "Failed to restore database '$db'."
  }
  Write-Host "  Restored $db OK."
}

if (-not $SkipAlembic) {
  $ApiDir = Join-Path $RepoRoot "apps\api"
  $AlembicExe = Join-Path $ApiDir ".venv\Scripts\alembic.exe"
  if (Test-Path $AlembicExe) {
    Write-Host "`nRunning Alembic upgrade head (central + tenants)..."
    Push-Location $ApiDir
    try {
      & $AlembicExe -c alembic.ini upgrade head
      foreach ($entry in $entries) {
        if (-not $entry.is_central) {
          & $AlembicExe -c alembic.tenant.ini -x "database_name=$($entry.name)" upgrade head
        }
      }
    } finally {
      Pop-Location
    }
  } else {
    Write-Host "`nNote: apps\api\.venv\Scripts\alembic.exe not found — skipped Alembic check."
  }
}

Write-Host "`nAll done! Your local PostgreSQL databases are synced and ready."
Write-Host "Restart the FastAPI backend so it refreshes cached database connections."
