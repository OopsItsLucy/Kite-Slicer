# Installation test for disposable GitHub-hosted Windows runners only.
# -Smoke also runs the online first launch and the offline relaunch.
# The caller supplies NODE_PATH for playwright-core.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Setup,
    [Parameter(Mandatory)][string]$Msi,
    [switch]$Smoke
)

$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_OS -ne 'Windows' -or
    $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or
    -not [Environment]::Is64BitProcess) {
    throw 'This test installs software. Use a disposable GitHub-hosted Windows x64 runner.'
}
$setupPath = (Resolve-Path -LiteralPath $Setup).ProviderPath
$msiPath = (Resolve-Path -LiteralPath $Msi).ProviderPath
$started = Get-Date
$removalLog = Join-Path $env:RUNNER_TEMP 'kite-uninstall.log'
if ($Smoke) {
    $smokeScript = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'desktop-smoke.cjs')).ProviderPath
    $smokeLog = Join-Path $env:RUNNER_TEMP 'kite-desktop-smoke.log'
    $node = Get-Command -Name node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1 -ExpandProperty Source
}
$folder = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Kite Slicer'
$app = Join-Path $folder 'Kite Slicer.exe'
$link = Join-Path ([Environment]::GetFolderPath('Programs')) 'Kite Slicer.lnk'
$components = 'HKCU:\Software\Kite Slicer\Components'
$installer = New-Object -ComObject WindowsInstaller.Installer
$db = $installer.OpenDatabase($msiPath, 0)
$view = $db.OpenView('SELECT `Property`, `Value` FROM `Property`')
$view.Execute()
$props = @{}
while ($row = $view.Fetch()) { $props[$row.StringData(1)] = $row.StringData(2) }
$view.Close()
$product = $props.ProductCode
if ($product -notmatch '^\{[0-9A-F]{8}-(?:[0-9A-F]{4}-){3}[0-9A-F]{12}\}$' -or
    $props.ProductName -ne 'Kite Slicer' -or $props.ARPCOMMENTS -ne 'Kite Slicer - Desktop' -or
    $props.ContainsKey('ALLUSERS')) { throw 'Unexpected MSI identity or installation context' }
$userKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$product"
$machineKey = "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$product"

function Assert-KiteStopped {
    $running = @(Get-Process -Name 'Kite Slicer' -ErrorAction SilentlyContinue)
    if ($running.Count) { throw "Unexpected Kite Slicer processes $($running.Id -join ', ')" }
}

function Invoke-KiteSetup([string]$Option) {
    $run = Start-Process -FilePath $setupPath -ArgumentList $Option -Wait -PassThru -WindowStyle Hidden
    Write-Host "Setup $Option exited with $($run.ExitCode)"
    if ($run.ExitCode -ne 0) { throw "Setup $Option failed" }
    Assert-KiteStopped
}

function Assert-KiteInstalled {
    # Query the MSI registration itself. Uninstall registry views differ
    # between Windows images and are not the authority for per-user context.
    $entries = $installer.ProductsEx($product, '', 7)
    $state = $installer.ProductState($product)
    Write-Host "MSI state $state. Instances $($entries.Count()). App $(Test-Path -LiteralPath $app). Shortcut $(Test-Path -LiteralPath $link)."
    if ($entries.Count() -ne 1 -or $state -ne 5) { throw 'MSI registration missing or ambiguous' }
    $entry = $entries.Item(0)
    Write-Host "Context $($entry.Context()). Version $($entry.InstallProperty('VersionString'))."
    if ($entry.Context() -ne 2) { throw 'Expected a per-user MSI registration' }
    if ($entry.ProductCode() -ne $product) { throw 'Unexpected MSI product code' }
    if ($entry.InstallProperty('InstalledProductName') -ne 'Kite Slicer') { throw 'Unexpected installed product name' }
    if ($entry.InstallProperty('VersionString') -ne $props.ProductVersion) { throw 'Unexpected MSI product version' }
    Write-Host "Add/Remove Programs in user view $(Test-Path -LiteralPath $userKey), machine view $(Test-Path -LiteralPath $machineKey)"
    if ($installer.ProductsEx($product, '', 4).Count() -ne 0) { throw 'Unexpected machine-wide installation' }
    if (-not (Test-Path -LiteralPath $app -PathType Leaf) -or
        -not (Test-Path -LiteralPath $link -PathType Leaf)) { throw 'Missing app or shortcut' }
    $shell = New-Object -ComObject WScript.Shell
    if ($shell.CreateShortcut($link).TargetPath -ne $app) { throw 'Unexpected Start menu shortcut target' }
    $metadata = Get-Content -LiteralPath "$folder\resources\app\distribution.json" -Raw | ConvertFrom-Json
    if ($metadata.personal -ne $false -or $metadata.platform -ne 'win-x64' -or
        $metadata.version -ne (Get-Item -LiteralPath $setupPath).VersionInfo.ProductVersion -or
        (Test-Path -LiteralPath "$folder\resources\app\local")) { throw 'Unexpected installed distribution' }
    if ((Get-Item -LiteralPath $components).GetValueNames().Count -eq 0) { throw 'Missing component markers' }
    Write-Host "Confirmed per-user installation, shortcut and version $($metadata.version)"
}

Assert-KiteStopped
foreach ($key in @($folder, $link, $userKey, $machineKey, $components)) {
    if (Test-Path -LiteralPath $key) { throw "Existing Kite data at $key. Refusing to modify this machine." }
}
if ($installer.ProductState($product) -eq 5) { throw 'Kite Slicer is already installed' }
try {
    Invoke-KiteSetup '--verify'
    if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $userKey)) { throw 'Verification installed files' }
    Invoke-KiteSetup '--quiet'
    Assert-KiteInstalled
    Invoke-KiteSetup '--quiet'
    Assert-KiteInstalled
    if ($Smoke) {
        Write-Host "Running the installed desktop test. Log at $smokeLog"
        & $node $smokeScript $app 2>&1 | ForEach-Object { "$_" } | Tee-Object -FilePath $smokeLog
        if ($LASTEXITCODE -ne 0) { throw "Desktop smoke test exited with $LASTEXITCODE. See $smokeLog" }
    }
} catch {
    Write-Warning "$_"
    Get-WinEvent -FilterHashtable @{ LogName = 'Application'; ProviderName = 'MsiInstaller'; StartTime = $started } -ErrorAction SilentlyContinue |
        Where-Object { $_.Message -like '*Kite Slicer*' } | Select-Object -First 10 |
        ForEach-Object { Write-Warning "MSI event $($_.Id) $($_.Message)" }
    throw
} finally {
    if ($installer.ProductState($product) -eq 5 -or (Test-Path -LiteralPath $userKey)) {
        if ($Smoke) {
            # Electron subprocesses can still be exiting when Node returns.
            foreach ($child in @(Get-Process -Name 'Kite Slicer' -ErrorAction SilentlyContinue)) {
                if ($child.Path -eq $app) { [void]$child.WaitForExit(10000) }
            }
        }
        Assert-KiteStopped
        $msiexec = Join-Path ([Environment]::SystemDirectory) 'msiexec.exe'
        $options = "/x $product /qn /norestart MSIRESTARTMANAGERCONTROL=DisableShutdown /L*v ""$removalLog"""
        $remove = Start-Process -FilePath $msiexec -ArgumentList $options -Wait -PassThru -WindowStyle Hidden
        if ($remove.ExitCode -ne 0) {
            Get-Content -LiteralPath $removalLog -Tail 60 -ErrorAction SilentlyContinue
            throw "Removal exited with $($remove.ExitCode). See $removalLog"
        }
    }
}
Assert-KiteStopped
foreach ($key in @($folder, $link, $userKey, $machineKey)) {
    if (Test-Path -LiteralPath $key) { throw "Leftover installation at $key" }
}
if ($installer.ProductState($product) -eq 5 -or
    ((Test-Path -LiteralPath $components) -and (Get-Item -LiteralPath $components).GetValueNames().Count)) {
    throw 'Windows Installer registration or markers remain'
}
Write-Host "Verified setup, installation, repair and removal for $product"
