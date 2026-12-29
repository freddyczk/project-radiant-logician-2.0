<#
.SYNOPSIS
    Starts the Tama-Neko 2.0 FastAPI backend and static frontend dev servers.
.DESCRIPTION
    Launches two cleanly labeled PowerShell windows for the backend (port 8000)
    and frontend static server (port 5500), prints the URLs, and opens the app
    in the default browser.
#>

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$VenvPython = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
$EnvFile = Join-Path $ProjectRoot "backend\.env"
$FrontendDir = Join-Path $ProjectRoot "frontend"

Write-Host "=== Starting Tama-Neko 2.0 Dev Servers ===" -ForegroundColor Cyan

if (-not (Test-Path $VenvPython)) {
    Write-Host "[ERROR] Virtual environment not found at .venv\Scripts\python.exe" -ForegroundColor Red
    Write-Host "Run .\scripts\setup_windows.ps1 first." -ForegroundColor Yellow
    exit 1
}

if (-not (Test-Path $EnvFile)) {
    Write-Host "[WARNING] backend/.env is missing!" -ForegroundColor Yellow
    Write-Host "Copy backend/.env.example to backend/.env and set your Supabase & Gemini keys." -ForegroundColor Yellow
}

if (-not (Test-Path $FrontendDir)) {
    New-Item -ItemType Directory -Path $FrontendDir | Out-Null
    Write-Host "[INFO] Created missing frontend/ directory." -ForegroundColor Yellow
}

$BackendCommand = '$Host.UI.RawUI.WindowTitle = ''Tama-Neko 2.0 - Backend (8000)''; Write-Host ''=== Tama-Neko 2.0 FastAPI Backend (http://127.0.0.1:8000) ==='' -ForegroundColor Cyan; .venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000'
$FrontendCommand = '$Host.UI.RawUI.WindowTitle = ''Tama-Neko 2.0 - Frontend (5500)''; Write-Host ''=== Tama-Neko 2.0 Static Frontend (http://127.0.0.1:5500) ==='' -ForegroundColor Cyan; .venv\Scripts\python.exe -m http.server 5500 --directory frontend --bind 127.0.0.1'

Start-Process -FilePath "powershell.exe" `
    -ArgumentList "-NoExit", "-Command", $BackendCommand `
    -WorkingDirectory $ProjectRoot

Start-Process -FilePath "powershell.exe" `
    -ArgumentList "-NoExit", "-Command", $FrontendCommand `
    -WorkingDirectory $ProjectRoot

Write-Host ""
Write-Host "Servers launching in separate labeled PowerShell windows:" -ForegroundColor Green
Write-Host "  Frontend : http://127.0.0.1:5500" -ForegroundColor Cyan
Write-Host "  Swagger  : http://127.0.0.1:8000/docs" -ForegroundColor Cyan
Write-Host ""
Write-Host "Waiting briefly before opening the browser..." -ForegroundColor DarkGray

Start-Sleep -Seconds 2
Start-Process "http://127.0.0.1:5500"
