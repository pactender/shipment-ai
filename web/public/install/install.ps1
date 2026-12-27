# Shipment AI CLI - Transparent Windows Installer (PowerShell 5.1 / 7+)
# Plain-text, auditable, user-scope only (NO admin rights, NO telemetry, NO hidden files).
# Usage:
#   irm "https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.ps1" | iex

$ErrorActionPreference = "Stop"

# Ensure modern TLS on PowerShell 5.1
try {
    $proto = [Net.SecurityProtocolType]::Tls12
    if ([Enum]::GetNames([Net.SecurityProtocolType]) -contains "Tls13") {
        $proto = $proto -bor [Net.SecurityProtocolType]::Tls13
    }
    [Net.ServicePointManager]::SecurityProtocol = $proto
} catch {
    # Ignore on platforms where ServicePointManager is restricted
}

$DefaultServer = if ($env:SHIPMENT_SERVER_URL) { $env:SHIPMENT_SERVER_URL.TrimEnd("/") } else { "https://shipment-ai.glassbox-lab-ai.workers.dev" }
$InstallDir = Join-Path $HOME ".shipment-ai"
$VenvDir = Join-Path $InstallDir "venv"
$BinDir = Join-Path $InstallDir "bin"
$AppDir = Join-Path $InstallDir "app"
$RepoUrl = if ($env:SHIPMENT_REPO_URL) { $env:SHIPMENT_REPO_URL } else { "" }

Write-Host ""
Write-Host "Shipment AI CLI Installer (Windows, user-scope only)" -ForegroundColor Cyan
Write-Host "Install folder: $InstallDir"
Write-Host "Default server: $DefaultServer"

function Test-PythonCandidate {
    param(
        [string]$Exe,
        [string[]]$PrefixArgs = @()
    )
    if (-not $Exe -or -not (Test-Path $Exe)) { return $null }
    try {
        $ver = & $Exe @PrefixArgs -c "import sys; print(f'{sys.version_info[0]}.{sys.version_info[1]}' if sys.version_info >= (3,9) else '')" 2>$null
        if ($LASTEXITCODE -eq 0 -and $ver -and $ver.Trim() -match "^\d+\.\d+$") {
            return @{ Exe = $Exe; Args = $PrefixArgs; Version = $ver.Trim() }
        }
    } catch {
        return $null
    }
    return $null
}

function Find-Python39Plus {
    $candidates = @()
    $storeCandidates = @()
    $pyLauncher = Get-Command py -ErrorAction SilentlyContinue
    if ($pyLauncher -and $pyLauncher.Source) {
        $candidates += ,@{ Exe = $pyLauncher.Source; Args = @("-3") }
    }
    foreach ($name in @("python3", "python")) {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd -and $cmd.Source) {
            if ($cmd.Source -match "\\Microsoft\\WindowsApps\\") {
                $storeCandidates += ,@{ Exe = $cmd.Source; Args = @() }
            } else {
                $candidates += ,@{ Exe = $cmd.Source; Args = @() }
            }
        }
    }
    # Common per-user & system Python locations if not yet on PATH
    $searchPatterns = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python3*\python.exe"),
        "C:\Python3*\python.exe",
        (Join-Path $env:ProgramFiles "Python3*\python.exe")
    )
    foreach ($pattern in $searchPatterns) {
        $pyFiles = Get-ChildItem -Path $pattern -ErrorAction SilentlyContinue | Sort-Object FullName -Descending
        foreach ($f in $pyFiles) {
            $candidates += ,@{ Exe = $f.FullName; Args = @() }
        }
    }
    # Try real installations first, then fall back to WindowsApps only if needed
    foreach ($c in ($candidates + $storeCandidates)) {
        $ok = Test-PythonCandidate -Exe $c.Exe -PrefixArgs $c.Args
        if ($ok) { return $ok }
    }
    return $null
}

$PyInfo = Find-Python39Plus
if (-not $PyInfo) {
    throw "Python 3.9 or newer is required. Install it from https://www.python.org/downloads/ (check 'Add Python to PATH'), open a new terminal, and re-run this command."
}
Write-Host ("Using Python {0} ({1})" -f $PyInfo.Version, $PyInfo.Exe)

New-Item -ItemType Directory -Force -Path $InstallDir, $BinDir, $AppDir | Out-Null

$VenvPy = Join-Path $VenvDir "Scripts\python.exe"
$NeedsVenv = -not (Test-Path $VenvPy)
if (-not $NeedsVenv) {
    & $VenvPy -m pip --version *> $null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Existing virtual environment looks incomplete; recreating..."
        Remove-Item -Recurse -Force $VenvDir -ErrorAction SilentlyContinue
        $NeedsVenv = $true
    }
}

if ($NeedsVenv) {
    Write-Host "Creating isolated Python virtual environment..."
    & $PyInfo.Exe @($PyInfo.Args) -m venv $VenvDir
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $VenvPy)) {
        throw "Failed to create Python virtual environment in $VenvDir."
    }
}

$IsLocalShipmentRepo = $false
if (Test-Path ".\pyproject.toml") {
    $tomlText = Get-Content -Path ".\pyproject.toml" -Raw -ErrorAction SilentlyContinue
    if ($tomlText -match 'name\s*=\s*"shipment-ai-cli"') {
        $IsLocalShipmentRepo = $true
    }
}

if ($RepoUrl) {
    Write-Host "Installing shipment-ai-cli from $RepoUrl ..."
    & $VenvPy -m pip install --disable-pip-version-check --upgrade "git+$RepoUrl"
    if ($LASTEXITCODE -ne 0) { throw "Failed to install shipment-ai-cli from $RepoUrl." }
    $LaunchTarget = "-m shipment_cli.cli"
} elseif ($IsLocalShipmentRepo) {
    Write-Host "Installing shipment-ai-cli from current local repository..."
    & $VenvPy -m pip install --disable-pip-version-check --upgrade .
    if ($LASTEXITCODE -ne 0) { throw "Failed to install shipment-ai-cli from current folder." }
    $LaunchTarget = "-m shipment_cli.cli"
} else {
    Write-Host "Installing httpx dependency..."
    & $VenvPy -m pip install --disable-pip-version-check --quiet --upgrade "httpx>=0.27.0"
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to install httpx dependency. Check your internet connection and retry."
    }
    $CliFile = Join-Path $AppDir "shipment_cli.py"
    $TmpFile = "$CliFile.tmp"
    $CliUrl = "$DefaultServer/install/shipment_cli.py"
    Write-Host "Downloading auditable CLI script from $CliUrl ..."
    try {
        Invoke-WebRequest -Uri $CliUrl -OutFile $TmpFile -UseBasicParsing -TimeoutSec 30
    } catch {
        Remove-Item -Force $TmpFile -ErrorAction SilentlyContinue
        throw "Failed to download CLI script from $CliUrl : $($_.Exception.Message)"
    }
    if (-not (Test-Path $TmpFile) -or (Get-Item $TmpFile).Length -lt 1000) {
        Remove-Item -Force $TmpFile -ErrorAction SilentlyContinue
        throw "Downloaded CLI script was unexpectedly empty or incomplete."
    }
    Move-Item -Force -Path $TmpFile -Destination $CliFile
    $Hash = (Get-FileHash -Path $CliFile -Algorithm SHA256).Hash.ToLower()
    Write-Host "SHA-256: $Hash"
    $LaunchTarget = "`"$CliFile`""
}

$CmdPath = Join-Path $BinDir "shipment.cmd"
@"
@echo off
setlocal
if not defined SHIPMENT_SERVER_URL set "SHIPMENT_SERVER_URL=$DefaultServer"
"$VenvPy" $LaunchTarget %*
exit /b %ERRORLEVEL%
"@ | Set-Content -Path $CmdPath -Encoding ASCII

# Verify the installed command launches cleanly
$VerOut = & $CmdPath --version 2>&1
if ($LASTEXITCODE -ne 0) {
    throw "Installation verification failed: $VerOut"
}
Write-Host "Verified: $VerOut" -ForegroundColor Green

# Add user BinDir to User PATH only if not already present (never touches System PATH)
$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
$UserParts = @()
if ($UserPath) {
    $UserParts = $UserPath.Split(";") | Where-Object { $_.Trim() -ne "" }
}
if ($UserParts -inotcontains $BinDir) {
    $NewPath = if ($UserParts.Count -gt 0) { ($UserParts + $BinDir) -join ";" } else { $BinDir }
    [Environment]::SetEnvironmentVariable("Path", $NewPath, "User")
    Write-Host "Added $BinDir to your user PATH."
}

# Also expose in the CURRENT terminal session so 'shipment' works immediately
$ProcParts = @()
if ($env:Path) {
    $ProcParts = $env:Path.Split(";") | Where-Object { $_.Trim() -ne "" }
}
if ($ProcParts -inotcontains $BinDir) {
    $env:Path = "$BinDir;$env:Path"
}

Write-Host ""
Write-Host "Done! Run 'shipment' right now (or 'shipment --solve ""molar mass Ca(OH)2""')." -ForegroundColor Green
Write-Host "Uninstall anytime: Remove-Item -Recurse -Force `"$InstallDir`""
Write-Host ""
