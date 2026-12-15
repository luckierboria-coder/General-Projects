$ErrorActionPreference = 'Stop'
$installers = @(Get-ChildItem release -File -Filter '*Setup*.exe')
if ($installers.Count -ne 1) { throw 'Expected one Windows installer' }
$installer = $installers[0].FullName
$installation = Join-Path $env:TEMP 'PIC-Installer-Smoke'
$app = Join-Path $installation 'Personal Infinite Chat.exe'
$userData = Join-Path $env:LOCALAPPDATA 'Personal Infinite Chat'
$dataFile = Join-Path $userData 'pic-ci-install-probe.txt'

function Invoke-Process([string]$File, [string[]]$Parameters) {
    $process = Start-Process -FilePath $File -ArgumentList $Parameters -PassThru
    if (!$process.WaitForExit(90000)) {
        Stop-Process -Id $process.Id -Force
        throw "Process timed out: $File"
    }
    if ($process.ExitCode -ne 0) { throw "Exit code $($process.ExitCode) from $File" }
}

New-Item -ItemType Directory -Path $userData -Force | Out-Null
Set-Content -LiteralPath $dataFile -Value 'PIC user data'
Invoke-Process $installer @('/S', "/D=$installation")
if (!(Test-Path -LiteralPath $app -PathType Leaf)) { throw 'Application missing after install' }
Invoke-Process $app @('--pic-smoke-test')
Invoke-Process $installer @('/S', "/D=$installation")
if (!(Test-Path -LiteralPath $app -PathType Leaf)) { throw 'Application missing after reinstall' }
Invoke-Process $app @('--pic-smoke-test')
$uninstaller = Get-ChildItem -LiteralPath $installation -Filter 'Uninstall*.exe' | Select-Object -First 1
if (!$uninstaller) { throw 'Uninstaller missing' }
Invoke-Process $uninstaller.FullName @('/S')
for ($i = 0; $i -lt 40 -and (Test-Path -LiteralPath $app); $i++) { Start-Sleep -Milliseconds 250 }
if (Test-Path -LiteralPath $app) { throw 'Application remains after uninstall' }
if ((Get-Content -LiteralPath $dataFile -Raw).Trim() -ne 'PIC user data') { throw 'User-data probe did not survive' }
Remove-Item -LiteralPath $dataFile
