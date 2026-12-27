# SPDX-License-Identifier: MPL-2.0
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or !$env:RUNNER_TEMP) {
    throw 'Use a disposable hosted Windows runner'
}
$root = Join-Path $env:RUNNER_TEMP ("rhizo-" + [guid]::NewGuid())
New-Item $root -ItemType Directory | Out-Null
$env:WEBVIEW2_USER_DATA_FOLDER = "$root\profile"
$install = "$root\app"
$old = $env:RHIZO_PREVIOUS_INSTALLER
if (!$old -or !$env:RHIZO_PREVIOUS_SHA256) {
    throw 'Set RHIZO_PREVIOUS_INSTALLER and RHIZO_PREVIOUS_SHA256 from scripts/previous-release.mjs'
}
if ((Get-FileHash $old).Hash -ne $env:RHIZO_PREVIOUS_SHA256) { throw 'Wrong prior setup' }
# After a release the qualification must run against the bytes the public Release ships, so a
# dispatched run names that installer explicitly. A branch build keeps its own bundled output.
$candidate = if ($env:RHIZO_CANDIDATE_INSTALLER) {
    if (!$env:RHIZO_CANDIDATE_SHA256) { throw 'Set RHIZO_CANDIDATE_SHA256 with RHIZO_CANDIDATE_INSTALLER' }
    if ((Get-FileHash $env:RHIZO_CANDIDATE_INSTALLER).Hash -ne $env:RHIZO_CANDIDATE_SHA256) { throw 'Wrong published setup' }
    (Get-Item $env:RHIZO_CANDIDATE_INSTALLER).FullName
} else {
    if ($env:RHIZO_CANDIDATE_SHA256) { throw 'Set RHIZO_CANDIDATE_INSTALLER with RHIZO_CANDIDATE_SHA256' }
    (Get-Item src-tauri/target/release/bundle/nsis/*-setup.exe).FullName
}
Write-Host "Candidate installer $candidate"
$exe = "$install\rhizomaybor-desktop.exe"
# The NSIS payload can differ from the loose executable. Compare with the payload that
# actually shipped in this setup, independently extracted before the probe.
$loose = (Get-FileHash src-tauri/target/release/rhizomaybor-desktop.exe).Hash
function Get-PackagedHash([string]$setup,[string]$folder) {
    & 7z.exe e "-o$folder" $setup rhizomaybor-desktop.exe | Out-Host
    if ($LASTEXITCODE) { throw 'Unable to extract installer payload' }
    return (Get-FileHash "$folder/rhizomaybor-desktop.exe").Hash
}
$production = Get-PackagedHash $candidate "$root/new-payload"
$historical = Get-PackagedHash $old "$root/old-payload"
Write-Host "Pre-bundle $loose candidate payload $production historical payload $historical"
if ($production -eq $historical) { throw 'Candidate installer contains unchanged historical executable' }
# The untouched installer has already been packaged and uploaded. Attach the
# fixed driver to the local main webview only in this disposable runner build.
$files = Get-ChildItem out,src-tauri/src -Recurse -File
$hashes = $files | Get-FileHash
$driver = Get-Content scripts/windows-recovery.js -Raw
$driver.Replace('__ROOT__',($root | ConvertTo-Json)).Replace('__DEMO__',(Get-Content examples/project/rhizomaybor.project.json -Raw)) | Set-Content "$root/fixture.js" -Encoding utf8NoBOM
node --check "$root/fixture.js"
if ($LASTEXITCODE) { throw 'Invalid qualification fixture' }
$env:RHIZO_FIXTURE = "$root/fixture.js"
$env:RHIZO_GARDEN = "$root/garden"
$env:RHIZO_TRACE = "$root/load.log"
$entry = (Resolve-Path 'src-tauri/src/lib.rs').Path
$original = [IO.File]::ReadAllText($entry)
$hook = @'
        .on_page_load(|view, payload| {
            if view.label() == "main" && payload.url().host_str() == Some("tauri.localhost")
                && matches!(payload.event(), tauri::webview::PageLoadEvent::Finished)
            {
                std::fs::write(env!("RHIZO_TRACE"), payload.url().path()).unwrap();
                view.eval(include_str!(env!("RHIZO_FIXTURE"))).unwrap();
            }
        })
'@
# Provide a deterministic directory instead of opening a modal native picker.
# Leave the frontend and all file IPC intact.
$picker = '.plugin(tauri::plugin::Builder::<_, ()>::new("dialog").invoke_handler(tauri::generate_handler![open]).build())'
$selection = '#[tauri::command] fn open() -> String { env!("RHIZO_GARDEN").to_owned() }'
$anchor = '.plugin(tauri_plugin_dialog::init())'
if (!$original.Contains($anchor)) { throw 'Missing app entry point' }
@{build=@{beforeBuildCommand='node --version'}} | ConvertTo-Json | Set-Content "$root/test.json" -Encoding utf8NoBOM
try {
    [IO.File]::WriteAllText($entry,$original.Replace($anchor, $picker + $hook) + [Environment]::NewLine + $selection)
    node node_modules/@tauri-apps/cli/tauri.js build --no-bundle --config "$root/test.json"
    if ($LASTEXITCODE) { throw 'Driver build failed' }
} finally { [IO.File]::WriteAllText($entry,$original) }
if (Compare-Object $hashes ($files | Get-FileHash) -Property Path,Hash) { throw 'Source mismatch' }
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
function Get-StartupEntriesForTest {
    foreach ($scope in 'HKCU','HKLM') {
        foreach ($key in 'Run','RunOnce') {
            $path = $scope + ":\Software\Microsoft\Windows\CurrentVersion\$key"
            if (Test-Path -LiteralPath $path) {
                $item = Get-Item -LiteralPath $path
                foreach ($name in $item.GetValueNames()) {
                    "$path\$name=" + $item.GetValue($name)
                }
            }
        }
    }
}
function Install-PackageForTest([string]$path) {
    $prior = @(Get-StartupEntriesForTest)
    Write-Host "installer $path $((Get-FileHash $path).Hash)"
    Invoke-Setup $path "/S /D=$install"
    $changed = @(Get-StartupEntriesForTest | Where-Object { $_ -notin $prior })
    Write-Host "Added or modified Run/RunOnce entries $($changed.Count)"
    if ($changed | Where-Object { $_ -match 'Rhizomaybor' -or $_.Contains($install) }) {
        throw 'Unexpected application startup entry'
    }
    $hash = (Get-FileHash $exe).Hash
    $expected = if ($path -eq $candidate) { $production } else { $historical }
    if ($hash -ne $expected) { throw "Installer payload mismatch. Actual $hash expected $expected" }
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
    if (Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exe)) -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) { throw 'Unexpected background editor' }
    $phase | Set-Content "$root\rhizomaybor.project.json" -Encoding utf8NoBOM
    $result = "$root\$phase\.rhizomaybor\project.json"
    $app = Start-Process -FilePath $probe -WindowStyle Hidden -PassThru
    try {
        for ($i=0; $i -lt 180 -and !(Test-Path $result) -and !$app.HasExited; $i++) { Start-Sleep -Milliseconds 500 }
        if (Test-Path $env:RHIZO_TRACE) { Write-Host "Loaded $(Get-Content $env:RHIZO_TRACE)" }
        if (!(Test-Path $result)) {
            Write-Host "Driver status for $phase $((Test-Path "$root/started-$phase/.rhizomaybor/project.json"))"
            throw "Missing editor response for $phase" }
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
# WebView2 150+ ignores WEBVIEW2_* on elevated hosts. Launch only the
# installed-app test as a disposable standard user, leaving policies intact.
$account = 'rhizo' + [guid]::NewGuid().ToString('N').Substring(0,10)
$password = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA!5') -AsPlainText -Force
$user = New-LocalUser -Name $account -Password $password -AccountExpires (Get-Date).AddHours(2)
$credential = [pscredential]::new("$env:COMPUTERNAME\$account", $password)
function Grant-TestFolder([string]$dir) {
    icacls $dir /grant "*$($user.SID.Value):(OI)(CI)M"
    if ($LASTEXITCODE) { throw 'Cannot grant disposable user access to fixture' }
}
function Test-Installed([string]$phase) {
    $out = "$root\$phase.out"
    $err = "$root\$phase.err"
    $arguments = @('scripts/windows-installed.mjs', $exe, $root, $phase)
    $process = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList $arguments -WindowStyle Hidden `
        -Credential $credential -LoadUserProfile -WorkingDirectory (Get-Location).Path -PassThru `
        -Environment @{RUNNER_ENVIRONMENT=$env:RUNNER_ENVIRONMENT; RUNNER_TEMP=$env:RUNNER_TEMP; TEMP=$root; TMP=$root} `
        -RedirectStandardOutput $out -RedirectStandardError $err
    if (!$process.WaitForExit(240000)) { throw 'Installed WebView2 timeout' }
    Get-Content $out,$err
    if ($process.ExitCode) { throw "Installed WebView2 failed during $phase" }
}
try {
Start-Service seclogon
if (!(Get-LocalGroupMember -SID 'S-1-5-32-545' | Where-Object {$_.SID -eq $user.SID})) { Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $user }
Grant-TestFolder $root
Install-PackageForTest $old
Test-Installed 'upgrade-seed'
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
# Limit the low-space experiment to a new disposable virtual volume.
$volume = "$root\small.vhd"
$mount = "$root\limited"
New-Item -ItemType Directory -Path $mount | Out-Null
@"
create vdisk file="$volume" maximum=64 type=expandable
select vdisk file="$volume"
attach vdisk
create partition primary
format fs=ntfs quick label=RhizoTest
assign mount="$mount"
"@ | Set-Content "$root\volume.txt" -Encoding ascii
diskpart /s "$root\volume.txt"
if ($LASTEXITCODE) { throw 'Cannot prepare isolated disk space test' }
$disk = Get-Volume -FilePath "$mount\"
if ($disk.FileSystemLabel -ne 'RhizoTest' -or !$disk.Size -or $disk.Size -gt 64MB) { throw 'Unexpected test volume' }
$file = [IO.File]::Create("$mount\ballast")
try { $file.SetLength($disk.SizeRemaining - 4MB) } finally { $file.Dispose() }
$before = (Get-FileHash "$root/garden/.rhizomaybor/project.json").Hash
try {
    Grant-TestFolder $mount
    Test-Installed 'candidate'
} finally {
    @("select vdisk file=`"$volume`"", 'detach vdisk') | Set-Content "$root\detach.txt" -Encoding ascii
    diskpart /s "$root\detach.txt"
}
if ((Get-FileHash "$root/garden/.rhizomaybor/project.json").Hash -ne $before) { throw 'Unrelated project modified' }
if (Get-Process rhizomaybor-desktop -ErrorAction SilentlyContinue) { throw 'Unexpected background process' }
} finally { Remove-LocalUser -SID $user.SID }
