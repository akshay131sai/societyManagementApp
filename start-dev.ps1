# Starts the NestFlow local development stack (backend + frontend).
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File .\start-dev.ps1
#   powershell -ExecutionPolicy Bypass -File .\start-dev.ps1 -SkipDb
#
# Notes:
# - Backend:  FastAPI (uvicorn) on http://localhost:8000
# - Frontend: Vite dev server on http://localhost:5173
# - The backend expects PostgreSQL to be reachable (see .env / docker-compose).

[CmdletBinding()]
param(
    # Skip starting PostgreSQL via Docker Compose.
    [switch]$SkipDb,

    # Do not open new terminal windows; run both processes in this session as jobs.
    [switch]$NoNewWindows
)

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

function Write-Step([string]$Message) {
    Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Assert-Command([string]$Name, [string]$Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Required command '$Name' was not found. $Hint"
    }
}

function Assert-PathExists([string]$Path, [string]$Hint) {
    if (-not (Test-Path $Path)) {
        throw "Missing '$Path'. $Hint"
    }
}

Write-Host "NestFlow dev launcher" -ForegroundColor Green
Write-Host "Root: $Root"

Assert-Command "npm" "Install Node.js 20+ and ensure npm is on PATH."
Assert-PathExists (Join-Path $Root "apps\api\run.py") "Run this script from the repository root."
Assert-PathExists (Join-Path $Root "apps\web\package.json") "Run this script from the repository root."

if (-not (Test-Path (Join-Path $Root ".env"))) {
    Write-Warning ".env not found at repo root. Copy .env.example to .env before starting the backend."
}
if (-not (Test-Path (Join-Path $Root "apps\web\.env"))) {
    Write-Warning "apps/web/.env not found. Copy apps/web/.env.example to apps/web/.env if the frontend needs local config."
}

$venvPython = Join-Path $Root "apps\api\.venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Warning "Backend venv not found at apps/api/.venv. Create it and install deps first:"
    Write-Host "  cd apps/api"
    Write-Host "  python -m venv .venv"
    Write-Host "  .venv\Scripts\python -m pip install -r requirements.txt"
}

if (-not (Test-Path (Join-Path $Root "node_modules"))) {
    Write-Warning "node_modules not found at repo root. Run 'npm install' before starting the frontend."
}

if (-not $SkipDb) {
    if (Get-Command "docker" -ErrorAction SilentlyContinue) {
        Write-Step "Starting PostgreSQL (docker compose)"
        docker compose -f (Join-Path $Root "infrastructure\docker-compose.yml") up -d
        if ($LASTEXITCODE -ne 0) {
            throw "Failed to start PostgreSQL via Docker Compose."
        }
    }
    else {
        Write-Warning "Docker not found; skipping database startup. Ensure PostgreSQL is running and matches .env."
    }
}
else {
    Write-Step "Skipping database startup (-SkipDb)"
}

# Call the venv Python directly rather than `npm run api:dev`: the npm script
# uses forward slashes (.venv/Scripts/python), which cmd.exe on Windows rejects.
$backendCommand = "Set-Location '$Root\apps\api'; & '.\.venv\Scripts\python.exe' run.py"
$frontendCommand = "Set-Location '$Root'; npm run dev"

if ($NoNewWindows) {
    Write-Step "Starting backend and frontend as background jobs"
    $backendJob = Start-Job -Name "nestflow-backend" -ScriptBlock {
        param($rootPath)
        Set-Location (Join-Path $rootPath "apps\api")
        & ".\.venv\Scripts\python.exe" run.py
    } -ArgumentList $Root

    $frontendJob = Start-Job -Name "nestflow-frontend" -ScriptBlock {
        param($rootPath)
        Set-Location $rootPath
        npm run dev
    } -ArgumentList $Root

    Write-Host ""
    Write-Host "Backend job:  $($backendJob.Id) (nestflow-backend)" -ForegroundColor Green
    Write-Host "Frontend job: $($frontendJob.Id) (nestflow-frontend)" -ForegroundColor Green
    Write-Host "API:      http://localhost:8000" -ForegroundColor Green
    Write-Host "API docs: http://localhost:8000/docs" -ForegroundColor Green
    Write-Host "Web:      http://localhost:5173" -ForegroundColor Green
    Write-Host ""
    Write-Host "Use these commands to inspect/stop jobs:" -ForegroundColor DarkGray
    Write-Host "  Receive-Job -Id $($backendJob.Id) -Keep"
    Write-Host "  Receive-Job -Id $($frontendJob.Id) -Keep"
    Write-Host "  Stop-Job -Id $($backendJob.Id),$($frontendJob.Id); Remove-Job -Id $($backendJob.Id),$($frontendJob.Id)"
    return
}

Write-Step "Starting backend in a new terminal window"
Start-Process -FilePath "powershell.exe" -ArgumentList @(
    "-NoExit",
    "-ExecutionPolicy", "Bypass",
    "-Command", $backendCommand
) -WorkingDirectory $Root | Out-Null

Write-Step "Starting frontend in a new terminal window"
Start-Process -FilePath "powershell.exe" -ArgumentList @(
    "-NoExit",
    "-ExecutionPolicy", "Bypass",
    "-Command", $frontendCommand
) -WorkingDirectory $Root | Out-Null

Write-Host ""
Write-Host "Started." -ForegroundColor Green
Write-Host "API:      http://localhost:8000"
Write-Host "API docs: http://localhost:8000/docs"
Write-Host "Web:      http://localhost:5173"
Write-Host ""
Write-Host "Close the two opened terminal windows to stop the servers." -ForegroundColor DarkGray
