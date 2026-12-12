param(
    [switch]$Offline,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DriverDir = (Resolve-Path (Join-Path $ScriptDir '..\..')).Path
$CargoToml = Join-Path $DriverDir 'Cargo.toml'
$DistDir = Join-Path $DriverDir 'dist'

if ($env:DRIVER_VERSION) {
    $Version = $env:DRIVER_VERSION
} else {
    $TomlContent = Get-Content -Raw $CargoToml
    $Match = [regex]::Match($TomlContent, '(?ms)^\[workspace\.package\].*?^version\s*=\s*"([^"]+)"')
    if (-not $Match.Success) {
        throw "Failed to extract workspace version from $CargoToml"
    }
    $Version = $Match.Groups[1].Value
}

$IconPath = Join-Path $ScriptDir 'AppIcon.ico'
$LicenseRtf = Join-Path $ScriptDir 'License.rtf'
$WxsPath = Join-Path $ScriptDir 'quest-driver.wxs'
$SkillDir = Join-Path $DriverDir 'skill\quest-driver'

if (-not (Test-Path $IconPath)) {
    throw "Missing Windows icon: $IconPath"
}

if (-not $SkipBuild) {
    Write-Host "Building Windows release binaries..."
    $CargoArgs = @('build', '--release', '--manifest-path', $CargoToml, '-p', 'quest-driver-app', '--bin', 'quest-driver-app', '--bin', 'quest-driver-mcp')
    if ($Offline) {
        $CargoArgs += '--offline'
    }
    & cargo @CargoArgs
    if ($LASTEXITCODE -ne 0) {
        throw "cargo build failed with exit code $LASTEXITCODE"
    }
}

$BinDir = Join-Path $DriverDir 'target\release'
$AppExe = Join-Path $BinDir 'quest-driver-app.exe'
$McpExe = Join-Path $BinDir 'quest-driver-mcp.exe'

if (-not (Test-Path $AppExe) -or -not (Test-Path $McpExe)) {
    throw "Release binaries missing in $BinDir"
}

New-Item -ItemType Directory -Force -Path $DistDir | Out-Null
$MsiName = "Quest-Hub-Driver-$Version-windows-x86_64.msi"
$MsiPath = Join-Path $DistDir $MsiName
Remove-Item -Force -ErrorAction SilentlyContinue $MsiPath

Write-Host "Packaging $MsiPath (version $Version)..."
& wix build $WxsPath `
    -arch x64 `
    -ext WixToolset.UI.wixext `
    -d "Version=$Version" `
    -d "BinDir=$BinDir" `
    -d "SkillDir=$SkillDir" `
    -d "IconPath=$IconPath" `
    -d "LicenseRtf=$LicenseRtf" `
    -o $MsiPath

if ($LASTEXITCODE -ne 0) {
    throw "wix build failed with exit code $LASTEXITCODE"
}

Write-Host "Packaged:"
Get-Item $MsiPath | Format-Table Name, Length, LastWriteTime
