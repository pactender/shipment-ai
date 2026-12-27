# Shipment AI CLI — Transparent Windows Installer (PowerShell)
# Plain-text, auditable, user-scope only (NO admin rights, NO telemetry, NO registry hacks).
# Usage:
#   irm "https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.ps1" | iex

$ErrorActionPreference = "Stop"

$DefaultServer = if ($env:SHIPMENT_SERVER_URL) { $env:SHIPMENT_SERVER_URL } else { "https://shipment-ai.glassbox-lab-ai.workers.dev" }
$InstallDir = Join-Path $HOME ".shipment-ai"
$VenvDir = Join-Path $InstallDir "venv"
$BinDir = Join-Path $InstallDir "bin"
$AppDir = Join-Path $InstallDir "app"
$RepoUrl = if ($env:SHIPMENT_REPO_URL) { $env:SHIPMENT_REPO_URL } else { "" }

Write-Host ""
Write-Host "Shipment AI CLI Installer (Windows, user-scope only)" -ForegroundColor Cyan
Write-Host "Install folder: $InstallDir"
Write-Host "Default server: $DefaultServer"

$Py = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $Py) {
    $Py = (Get-Command py -ErrorAction SilentlyContinue).Source
}
if (-not $Py) {
    Write-Error "Python 3.9+ is required. Install it from https://www.python.org/downloads/ and re-run."
}

New-Item -ItemType Directory -Force -Path $InstallDir, $BinDir, $AppDir | Out-Null

if (-not (Test-Path (Join-Path $VenvDir "Scripts\python.exe"))) {
    Write-Host "Creating isolated Python virtual environment..."
    & $Py -m venv $VenvDir
}

$VenvPip = Join-Path $VenvDir "Scripts\pip.exe"
$VenvPy = Join-Path $VenvDir "Scripts\python.exe"

if ($RepoUrl) {
    Write-Host "Installing shipment-ai-cli from $RepoUrl ..."
    & $VenvPip install --upgrade "git+$RepoUrl"
    $LaunchTarget = "-m shipment_cli.cli"
} elseif (Test-Path ".\pyproject.toml") {
    Write-Host "Installing shipment-ai-cli from current local folder..."
    & $VenvPip install --upgrade .
    $LaunchTarget = "-m shipment_cli.cli"
} else {
    Write-Host "Installing httpx dependency..."
    & $VenvPip install --quiet --upgrade "httpx>=0.27.0"
    $CliFile = Join-Path $AppDir "shipment_cli.py"
    $CliUrl = "$DefaultServer/install/shipment_cli.py"
    Write-Host "Downloading auditable CLI script from $CliUrl ..."
    Invoke-WebRequest -Uri $CliUrl -OutFile $CliFile -UseBasicParsing
    $Hash = (Get-FileHash -Path $CliFile -Algorithm SHA256).Hash.ToLower()
    Write-Host "SHA-256: $Hash"
    $LaunchTarget = "`"$CliFile`""
}

$CmdPath = Join-Path $BinDir "shipment.cmd"
@"
@echo off
if "%SHIPMENT_SERVER_URL%"=="" set "SHIPMENT_SERVER_URL=$DefaultServer"
"$VenvPy" $LaunchTarget %*
"@ | Set-Content -Path $CmdPath -Encoding ASCII

# Add user BinDir to User PATH only if not already present (never touches System PATH)
$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (-not $UserPath) { $UserPath = "" }
if ($UserPath.Split(";") -notcontains $BinDir) {
    $NewPath = if ($UserPath) { "$UserPath;$BinDir" } else { $BinDir }
    [Environment]::SetEnvironmentVariable("Path", $NewPath, "User")
    Write-Host "Added $BinDir to your user PATH. Open a new terminal window."
}

Write-Host ""
Write-Host "Done! Run 'shipment' in a new terminal (or 'shipment --solve ""molar mass Ca(OH)2""')." -ForegroundColor Green
Write-Host "Uninstall anytime: Remove-Item -Recurse -Force `"$InstallDir`""
Write-Host ""
