# SPDX-License-Identifier: MPL-2.0
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or !$env:RUNNER_TEMP) {
    throw 'Use a disposable hosted Windows runner'
}
$root = Join-Path $env:RUNNER_TEMP ("rhizo-" + [guid]::NewGuid())
New-Item $root -ItemType Directory | Out-Null
$env:WEBVIEW2_USER_DATA_FOLDER = "$root\profile"
$install = "$root\app"
$old = "$env:RUNNER_TEMP\previous.exe"
if ((Get-FileHash $old).Hash -ne '2a6ef78dbb297b2042c91f144e4421f0ad34b4df5db9e7aeb15cd5ea9d492cc3') { throw 'Wrong prior setup' }
$candidate = (Get-Item src-tauri/target/release/bundle/nsis/*-setup.exe).FullName
$exe = "$install\rhizomaybor-desktop.exe"
$production = (Get-FileHash src-tauri/target/release/rhizomaybor-desktop.exe).Hash
# Only after the untouched installer upload. Use the same assets plus an
# external test driver in a disposable copy, without any new IPC command.
$front = "$root\frontend"
Copy-Item -LiteralPath out -Destination $front -Recurse
$files = Get-ChildItem out,src-tauri/src -Recurse -File
$hashes = $files | Get-FileHash
foreach ($html in @("$front\index.html","$front\editor\index.html")) {
    $source = Get-Content $html -Raw
    $source.Replace('</body>','<script src="/fixture.js"></script></body>') | Set-Content $html -Encoding utf8NoBOM
}
$driver = Get-Content scripts/windows-recovery.js -Raw
$driver.Replace('__ROOT__',($root | ConvertTo-Json)).Replace('__DEMO__',(Get-Content examples/project/rhizomaybor.project.json -Raw)) | Set-Content "$front\fixture.js" -Encoding utf8NoBOM
@{build=@{beforeBuildCommand='node --version';frontendDist=$front}} | ConvertTo-Json | Set-Content "$root\test.json" -Encoding utf8NoBOM
node node_modules/@tauri-apps/cli/tauri.js build --no-bundle --config "$root\test.json"
if ($LASTEXITCODE -or (Compare-Object $hashes ($files | Get-FileHash) -Property Path,Hash)) { throw 'Test build diverged' }
$probe = (Get-Item src-tauri/target/release/rhizomaybor-desktop.exe).FullName
Write-Host "Shared inputs=$($hashes.Count) production=$production test=$((Get-FileHash $probe).Hash) profile=$env:WEBVIEW2_USER_DATA_FOLDER"
function Invoke-Setup([string]$path,[string]$arguments) {
    $process = Start-Process -FilePath $path -WindowStyle Hidden -ArgumentList $arguments -PassThru
    if (!$process.WaitForExit(120000) -or $process.ExitCode) { throw "Installer failed $path" }
    Write-Host "setup $path code=0"
}
function Close-EditorForTest($app) {
    $app.Refresh()
    Write-Host "Closing PID=$($app.Id) window=$($app.MainWindowHandle) title=$($app.MainWindowTitle)"
    if ($app.MainWindowHandle -eq [IntPtr]::Zero -or !$app.CloseMainWindow()) { throw 'Missing responsive main window' }
    if (!$app.WaitForExit(10000)) { throw 'Package did not close' }
}
function Install-PackageForTest([string]$path) {
    Write-Host "installer $path $((Get-FileHash $path).Hash)"
    Invoke-Setup $path "/S /D=$install"
    $hash = (Get-FileHash $exe).Hash
    if ($path -eq $candidate -and $hash -ne $production) { throw 'Installer payload mismatch' }
    $renderer = $null
    $app = Start-Process -FilePath $exe -WindowStyle Hidden -PassThru
    try {
        for ($i=0; $i -lt 60; $i++) {
            Start-Sleep -Milliseconds 500
            $app.Refresh()
            $wv = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($app.Id) AND Name='msedgewebview2.exe'" | Select-Object -First 1
            if ($wv -and $app.MainWindowHandle -ne [IntPtr]::Zero -and $app.MainWindowTitle) {
                $renderer = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($wv.ProcessId) AND Name='msedgewebview2.exe'" |
                    Where-Object { $_.CommandLine -like '*--type=renderer*' }
                if ($renderer) { break }
            }
        }
        if (!$wv -or !$renderer -or $app.MainWindowHandle -eq [IntPtr]::Zero) { throw 'Invalid packaged WebView host' }
        Write-Host "launch $exe $hash PID=$($app.Id) WebView=$($wv.ExecutablePath)"
    } finally {
        if (!$app.HasExited) {
            Close-EditorForTest $app
        }
    }
}
function Test-Editor([string]$phase) {
    $phase | Set-Content "$root\rhizomaybor.project.json" -Encoding utf8NoBOM
    $result = "$root\$phase\.rhizomaybor\project.json"
    $app = Start-Process -FilePath $probe -WindowStyle Hidden -PassThru
    try {
        for ($i=0; $i -lt 180 -and !(Test-Path $result) -and !$app.HasExited; $i++) { Start-Sleep -Milliseconds 500 }
        $row = Get-Content $result -Raw | ConvertFrom-Json
        Write-Host "$phase $($row | ConvertTo-Json -Compress)"
        if (!$row.ok) { throw "Editor failure in $phase" }
    } finally {
        if (!$app.HasExited) {
            if ($phase -eq 'edit') { $app.Kill() } else { Close-EditorForTest $app }
            if (!$app.WaitForExit(10000)) { throw 'Editor did not exit' }
        }
        Start-Sleep -Seconds 2
    }
}
Install-PackageForTest $old
Test-Editor 'legacy'
Install-PackageForTest $candidate
Test-Editor 'edit'
Test-Editor 'recover'
if (!(Test-Path "$root/garden/dist/index.html")) { throw 'Missing static website' }
Invoke-Setup "$install\uninstall.exe" '/S'
for ($i=0; $i -lt 50 -and (Test-Path $exe); $i++) { Start-Sleep -Milliseconds 400 }
if (Test-Path $exe) { throw 'Uninstall failed' }
Install-PackageForTest $candidate
Test-Editor 'read'
