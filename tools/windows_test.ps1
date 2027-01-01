# Installation test for disposable GitHub-hosted Windows runners only.
# -Smoke also runs the online first launch and the offline relaunch.
# The caller supplies NODE_PATH for playwright-core.
# -UpgradeFrom uses a pinned published installer when -PreviousSetup is set.
# Otherwise a synthetic older MSI is built from the current payload.
# The desktop directory defaults to "desktop" next to the supplied MSI.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Setup,
    [Parameter(Mandatory)][string]$Msi,
    [switch]$Smoke,
    [string]$UpgradeFrom,
    [string]$PreviousSetup,
    [string]$Desktop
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
$version = (Get-Item -LiteralPath $setupPath).VersionInfo.ProductVersion
if ($Smoke) {
    $smokeScript = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'desktop-smoke.cjs')).ProviderPath
    $smokeLog = Join-Path $env:RUNNER_TEMP 'kite-desktop-smoke.log'
    $node = Get-Command -Name node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1 -ExpandProperty Source
}
$folder = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs\Kite Slicer'
$app = Join-Path $folder 'Kite Slicer.exe'
$link = Join-Path ([Environment]::GetFolderPath('Programs')) 'Kite Slicer.lnk'
$components = 'HKCU:\Software\Kite Slicer\Components'
$profiles = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'SlicerDesktop'
$preserved = @{}
$installer = New-Object -ComObject WindowsInstaller.Installer

function Get-KitePackage([string]$Path) {
    $db = $installer.OpenDatabase($Path, 0)
    $view = $db.OpenView('SELECT `Property`, `Value` FROM `Property`')
    [void]$view.Execute()
    $properties = @{}
    while ($row = $view.Fetch()) { $properties[$row.StringData(1)] = $row.StringData(2) }
    [void]$view.Close()
    if ($properties.ProductCode -notmatch '^\{[0-9A-F]{8}-(?:[0-9A-F]{4}-){3}[0-9A-F]{12}\}$' -or
        $properties.ProductName -ne 'Kite Slicer' -or $properties.ARPCOMMENTS -ne 'Kite Slicer - Desktop' -or
        $properties.ContainsKey('ALLUSERS')) { throw 'Unexpected MSI identity or installation context' }
    return $properties
}

$props = Get-KitePackage $msiPath
$product = $props.ProductCode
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

function Invoke-KiteMsi([string]$Arguments, [string]$LogName, [switch]$ExpectDowngradeBlock) {
    Assert-KiteStopped
    $msiexec = Join-Path ([Environment]::SystemDirectory) 'msiexec.exe'
    $log = Join-Path $env:RUNNER_TEMP $LogName
    $options = "$Arguments /qn /norestart MSIRESTARTMANAGERCONTROL=DisableShutdown /L*v ""$log"""
    $run = Start-Process -FilePath $msiexec -ArgumentList $options -Wait -PassThru -WindowStyle Hidden
    if ($ExpectDowngradeBlock) {
        $trace = Get-Content -LiteralPath $log -Raw
        if (($run.ExitCode -in 1603, 1638) -and $trace -match 'KITENEWER' -and $trace -match [regex]::Escape($product)) {
            Write-Host "Downgrade blocked with MSI result $($run.ExitCode)"
            return
        }
    } elseif ($run.ExitCode -eq 0) {
        return
    }
    Get-Content -LiteralPath $log -Tail 60 -ErrorAction SilentlyContinue
    throw "Unexpected MSI result $($run.ExitCode). See $log"
}

function Assert-KiteInstalled([hashtable]$Package = $props, [string]$Label = $version) {
    # Query the MSI registration itself. Uninstall registry views differ
    # between Windows images and are not the authority for per-user context.
    $code = $Package.ProductCode
    $entries = $installer.ProductsEx($code, '', 7)
    $state = $installer.ProductState($code)
    Write-Host "MSI state $state. Instances $($entries.Count()). App $(Test-Path -LiteralPath $app). Shortcut $(Test-Path -LiteralPath $link)."
    if ($entries.Count() -ne 1 -or $state -ne 5) { throw 'MSI registration missing or ambiguous' }
    $entry = $entries.Item(0)
    Write-Host "Context $($entry.Context()). Version $($entry.InstallProperty('VersionString'))."
    if ($entry.Context() -ne 2) { throw 'Expected a per-user MSI registration' }
    if ($entry.ProductCode() -ne $code) { throw 'Unexpected MSI product code' }
    if ($entry.InstallProperty('InstalledProductName') -ne 'Kite Slicer') { throw 'Unexpected installed product name' }
    if ($entry.InstallProperty('VersionString') -ne $Package.ProductVersion) { throw 'Unexpected MSI product version' }
    if ($installer.ProductsEx($code, '', 4).Count() -ne 0) { throw 'Unexpected machine-wide installation' }
    if (-not (Test-Path -LiteralPath $app -PathType Leaf) -or
        -not (Test-Path -LiteralPath $link -PathType Leaf)) { throw 'Missing app or shortcut' }
    $shell = New-Object -ComObject WScript.Shell
    if ($shell.CreateShortcut($link).TargetPath -ne $app) { throw 'Unexpected Start menu shortcut target' }
    $metadata = Get-Content -LiteralPath "$folder\resources\app\distribution.json" -Raw | ConvertFrom-Json
    $manifest = Get-Content -LiteralPath "$folder\resources\app\package.json" -Raw | ConvertFrom-Json
    if ($metadata.personal -ne $false -or $metadata.platform -ne 'win-x64' -or
        $metadata.version -ne $Label -or $manifest.version -ne $Label -or
        (Test-Path -LiteralPath "$folder\resources\app\local")) { throw 'Unexpected installed distribution' }
    if ((Get-Item -LiteralPath $components).GetValueNames().Count -eq 0) { throw 'Missing component markers' }
    Write-Host "Confirmed per-user installation, shortcut and version $($metadata.version)"
}

function Get-KiteReleasedPackage {
    $expected = 'eb09e4d503c3ffa53f3873e96d6b0d2863e239d82f2f1b5b7af1d25576325435'
    $path = (Resolve-Path -LiteralPath $PreviousSetup).ProviderPath
    if ($UpgradeFrom -ne '0.22.3' -or
        (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $expected -or
        (Get-Item -LiteralPath $path).VersionInfo.ProductVersion -ne $UpgradeFrom) {
        throw 'Previous installer does not match the published release'
    }
    $resource = [Reflection.Assembly]::LoadFile($path).GetManifestResourceStream('Kite.msi')
    if (-not $resource) { throw 'Previous installer has no MSI' }
    try {
        $output = [IO.File]::Open($previousMsi, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
        try { $resource.CopyTo($output) } finally { $output.Dispose() }
    } finally { $resource.Dispose() }
    Write-Host "Verified the published Windows installer for $UpgradeFrom"
}

function New-KitePreviousPackage {
    # Copy the neutral desktop into a private runner directory. Only the two
    # version labels and one obsolete test file differ from the current payload.
    $previousTree = Join-Path $trial 'desktop'
    Copy-Item -LiteralPath $Desktop -Destination $previousTree -Recurse -Force
    foreach ($name in 'package.json', 'distribution.json') {
        $file = Join-Path $previousTree "resources\app\$name"
        $data = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json -AsHashtable
        if ($data.version -ne $version) { throw 'Upgrade fixture source version mismatch' }
        $data.version = $UpgradeFrom
        $data | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath $file -Encoding utf8NoBOM
    }
    Set-Content -LiteralPath (Join-Path $previousTree $obsolete) -Value $UpgradeFrom
    & python (Join-Path $PSScriptRoot 'installer.py') $previousTree $previousMsi
    if ($LASTEXITCODE) { throw 'Previous MSI fixture build failed' }
}

function New-KiteUserData {
    # desktop.cjs stores the active user's profiles in the roaming folder.
    # The smoke test has an independent temporary workspace.
    New-Item -ItemType Directory -Path $profiles | Out-Null
    $printer = 'Creality/Creality K1 0.4 nozzle'
    $material = @{ uid = 'fixture'; id = $printer; name = 'Mint PLA'; material = 'Generic PLA @Creality K1 0.4 nozzle'
        color = '#44CCAA'; overrides = @{ flow = 0.97 } }
    $tool = @{ material = $material.material; color = $material.color; overrides = $material.overrides; profile = $material.uid }
    $machine = @{ name = 'My K1'; id = 'saved-k1'; setup = @{ id = $printer; preset = 'saved-k1'
        process = '0.20mm Standard @Creality K1 0.4 nozzle'; bed = 'High Temp Plate'
        tools = @($tool); settings = @{}; machine = @{} } }
    $workspace = @{ version = 2; config = @{ language = 'en' }
        profiles = @{ materials = @($material); machines = @($machine) }
        inventory = @{}; queue = @() }
    $device = @{ type = 'storage'; id = 'offline'; name = 'Offline K1'; profile = $printer
        variant = $machine.id; enabled = $false; places = 1 }
    $workspace | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath "$profiles\workspace.json" -Encoding utf8NoBOM
    $device | ConvertTo-Json -AsArray | Set-Content -LiteralPath "$profiles\devices.json" -Encoding utf8NoBOM
    foreach ($name in 'workspace.json', 'devices.json') {
        $preserved[$name] = (Get-FileHash -LiteralPath (Join-Path $profiles $name) -Algorithm SHA256).Hash
    }
}

function Assert-KiteUpgrade {
    if ($installer.ProductsEx($previous.ProductCode, '', 7).Count() -ne 0 -or
        (Test-Path -LiteralPath (Join-Path $folder $obsolete))) { throw 'Previous product or obsolete file remains' }
    foreach ($name in $preserved.Keys) {
        $hash = (Get-FileHash -LiteralPath (Join-Path $profiles $name) -Algorithm SHA256).Hash
        if ($hash -ne $preserved[$name]) { throw "User data changed in $name" }
    }
    Write-Host "Previous product gone. User profiles and offline printer preserved byte for byte."
}

Assert-KiteStopped
foreach ($key in @($folder, $link, $userKey, $machineKey, $components)) {
    if (Test-Path -LiteralPath $key) { throw "Existing Kite data at $key. Refusing to modify this machine." }
}
if ($installer.ProductsEx($product, '', 7).Count() -ne 0) { throw 'Kite Slicer is already installed' }
$products = @($product)
if ($PreviousSetup -and -not $UpgradeFrom) { throw 'Provide -UpgradeFrom with -PreviousSetup' }
if ($UpgradeFrom) {
    if ($UpgradeFrom -notmatch '^\d+\.\d+\.\d+(-preview\.\d+)?$') { throw 'Invalid fixture version' }
    if (Test-Path -LiteralPath $profiles) { throw 'Existing user workspace. Refusing to modify this machine.' }
    if (-not $Desktop) { $Desktop = Join-Path (Split-Path -Parent $msiPath) 'desktop' }
    $Desktop = (Resolve-Path -LiteralPath $Desktop).ProviderPath
    $trial = Join-Path $env:RUNNER_TEMP ("kite-upgrade-" + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $trial | Out-Null
    $previousMsi = Join-Path $trial 'Previous.msi'
    $obsolete = 'kite-upgrade-old.txt'
    if ($PreviousSetup) { Get-KiteReleasedPackage } else { New-KitePreviousPackage }
    $previous = Get-KitePackage $previousMsi
    if ($previous.ProductCode -eq $product -or $previous.UpgradeCode -ne $props.UpgradeCode -or
        [version]$previous.ProductVersion -ge [version]$props.ProductVersion -or
        $installer.ProductsEx($previous.ProductCode, '', 7).Count() -ne 0) {
        throw 'Expected an older, uninstalled version of the same product family'
    }
    $products += $previous.ProductCode
}
try {
    Invoke-KiteSetup '--verify'
    if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $userKey)) { throw 'Verification installed files' }
    if ($UpgradeFrom) {
        Write-Host "Testing upgrade from $UpgradeFrom to $version"
        Invoke-KiteMsi ('/i "{0}"' -f $previousMsi) 'kite-previous-install.log'
        Assert-KiteInstalled $previous $UpgradeFrom
        if (-not $PreviousSetup -and -not (Test-Path -LiteralPath (Join-Path $folder $obsolete))) { throw 'Missing old-version test file' }
        New-KiteUserData
    }
    Invoke-KiteSetup '--quiet'
    Assert-KiteInstalled
    if ($UpgradeFrom) {
        Assert-KiteUpgrade
        Invoke-KiteMsi ('/i "{0}"' -f $previousMsi) 'kite-downgrade.log' -ExpectDowngradeBlock
        Assert-KiteInstalled
        Assert-KiteUpgrade
    }
    Invoke-KiteSetup '--quiet'
    Assert-KiteInstalled
    if ($UpgradeFrom) { Assert-KiteUpgrade }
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
    if ($Smoke) {
        # Electron subprocesses can still be exiting when Node returns.
        foreach ($child in @(Get-Process -Name 'Kite Slicer' -ErrorAction SilentlyContinue)) {
            if ($child.Path -eq $app) { [void]$child.WaitForExit(10000) }
        }
    }
    foreach ($code in $products) {
        if ($installer.ProductsEx($code, '', 7).Count() -ne 0) {
            Invoke-KiteMsi "/x $code" "kite-uninstall-$code.log"
        }
    }
}
Assert-KiteStopped
foreach ($key in @($folder, $link, $userKey, $machineKey)) {
    if (Test-Path -LiteralPath $key) { throw "Leftover installation at $key" }
}
if ($installer.ProductsEx($product, '', 7).Count() -ne 0 -or
    ((Test-Path -LiteralPath $components) -and (Get-Item -LiteralPath $components).GetValueNames().Count)) {
    throw 'Windows Installer registration or markers remain'
}
if ($UpgradeFrom) { Assert-KiteUpgrade }
Write-Host "Verified setup, installation, repair and removal for $product"
