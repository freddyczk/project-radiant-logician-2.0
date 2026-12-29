<#
.SYNOPSIS
    Sets up the Windows development environment for Tama-Neko 2.0.
.DESCRIPTION
    Verifies Python, creates .venv if missing, installs backend dependencies,
    initializes backend/.env only if absent, ensures frontend/ exists, and
    verifies the 888-combination appearance catalog.
#>

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $ProjectRoot

try {
    Write-Host "=== Tama-Neko 2.0 Windows Setup ===" -ForegroundColor Cyan
    Write-Host "Workspace: $ProjectRoot" -ForegroundColor DarkGray

    # 1. Verify python or py launcher is available and functional
    $PythonExe = $null
    $PythonArgs = @()

    if (Get-Command python -ErrorAction SilentlyContinue) {
        $ver = & python --version 2>&1
        if ($LASTEXITCODE -eq 0) {
            $PythonExe = "python"
            Write-Host "[OK] Found $ver (via 'python')" -ForegroundColor Green
        }
    }

    if (-not $PythonExe -and (Get-Command py -ErrorAction SilentlyContinue)) {
        $ver = & py -3 --version 2>&1
        if ($LASTEXITCODE -eq 0) {
            $PythonExe = "py"
            $PythonArgs = @("-3")
            Write-Host "[OK] Found $ver (via 'py -3')" -ForegroundColor Green
        }
    }

    if (-not $PythonExe) {
        Write-Host "[ERROR] Neither 'python' nor 'py' was found on PATH." -ForegroundColor Red
        Write-Host "Install Python 3.14+ from https://www.python.org/downloads/ and re-run this script." -ForegroundColor Yellow
        exit 1
    }

    # 2. Create .venv if missing
    $VenvPython = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
    if (-not (Test-Path $VenvPython)) {
        Write-Host "Creating virtual environment in .venv..." -ForegroundColor Cyan
        & $PythonExe @PythonArgs -m venv .venv
        if ($LASTEXITCODE -ne 0) {
            throw "Failed to create virtual environment (.venv)."
        }
        Write-Host "[OK] Created .venv" -ForegroundColor Green
    } else {
        Write-Host "[OK] Virtual environment .venv already exists." -ForegroundColor Green
    }

    # 3. Upgrade pip
    Write-Host "Upgrading pip inside .venv..." -ForegroundColor Cyan
    & $VenvPython -m pip install --upgrade pip
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to upgrade pip."
    }

    # 4. Install backend/requirements.txt
    $ReqFile = Join-Path $ProjectRoot "backend\requirements.txt"
    Write-Host "Installing dependencies from backend/requirements.txt..." -ForegroundColor Cyan
    & $VenvPython -m pip install -r $ReqFile
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to install backend requirements."
    }
    Write-Host "[OK] Dependencies installed." -ForegroundColor Green

    # 5. Create backend/.env from backend/.env.example ONLY if missing
    $EnvFile = Join-Path $ProjectRoot "backend\.env"
    $EnvExample = Join-Path $ProjectRoot "backend\.env.example"
    if (-not (Test-Path $EnvFile)) {
        if (-not (Test-Path $EnvExample)) {
            throw "backend/.env.example was not found."
        }
        Copy-Item -Path $EnvExample -Destination $EnvFile
        Write-Host "[CREATED] backend/.env copied from backend/.env.example (please fill in your real keys)." -ForegroundColor Yellow
    } else {
        Write-Host "[OK] backend/.env already exists (kept untouched)." -ForegroundColor Green
    }

    # 6. Create empty frontend/ folder if missing
    $FrontendDir = Join-Path $ProjectRoot "frontend"
    if (-not (Test-Path $FrontendDir)) {
        New-Item -ItemType Directory -Path $FrontendDir | Out-Null
        Write-Host "[CREATED] Empty frontend/ directory." -ForegroundColor Green
    } else {
        Write-Host "[OK] frontend/ directory already exists." -ForegroundColor Green
    }

    # 7. Run 888-combination catalog self-check
    Write-Host "Running 888-combination catalog self-check..." -ForegroundColor Cyan
    & $VenvPython -m backend.catalog
    if ($LASTEXITCODE -ne 0) {
        throw "Catalog self-check failed."
    }

    Write-Host ""
    Write-Host "=== Setup Complete! Next Steps ===" -ForegroundColor Green
    Write-Host "1. Open backend/.env and confirm your Supabase & Gemini credentials are set."
    Write-Host "2. Run backend/schema.sql in your Supabase SQL Editor (idempotent; creates v2_ tables only)."
    Write-Host "3. Once Phase 2 backend/frontend files are added, start dev servers with:"
    Write-Host "     .\scripts\start_dev.ps1" -ForegroundColor Cyan
    Write-Host "4. Run API smoke tests in another terminal with:"
    Write-Host "     .\scripts\smoke_test.ps1" -ForegroundColor Cyan
}
finally {
    Pop-Location
}
