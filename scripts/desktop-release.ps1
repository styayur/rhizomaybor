# SPDX-License-Identifier: MPL-2.0
$ErrorActionPreference = 'Stop'
$cert = $null
if ($env:RHIZO_PFX -or $env:RHIZO_PASSWORD -or $env:RHIZO_SIGNER) {
    if (!$env:RHIZO_PFX -or !$env:RHIZO_PASSWORD -or $env:RHIZO_SIGNER -notmatch '^[0-9a-f]{40}$') {
        throw 'Incomplete Authenticode configuration'
    }
    if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REF_TYPE -ne 'tag') {
        throw 'Signing requires a hosted tag build'
    }
    $path = Join-Path $env:RUNNER_TEMP ([guid]::NewGuid().ToString() + '.pfx')
    try {
        [IO.File]::WriteAllBytes($path, [Convert]::FromBase64String($env:RHIZO_PFX))
        $password = ConvertTo-SecureString $env:RHIZO_PASSWORD -AsPlainText -Force
        $cert = Import-PfxCertificate -FilePath $path -CertStoreLocation Cert:\CurrentUser\My -Password $password |
            Where-Object { $_.HasPrivateKey -and $_.Thumbprint -eq $env:RHIZO_SIGNER }
        if (!$cert -or !$cert.Verify() -or $cert.Subject -eq $cert.Issuer) { throw 'Untrusted or unexpected signer' }
    } finally {
        $env:RHIZO_PFX = $env:RHIZO_PASSWORD = $null
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    }
}
try {
    if ($cert) {
        $config = Join-Path $env:RUNNER_TEMP 'sign.json'
        @{bundle=@{windows=@{certificateThumbprint=$cert.Thumbprint;digestAlgorithm='sha256';timestampUrl='http://timestamp.digicert.com';tsp=$true}}} |
            ConvertTo-Json -Depth 5 | Set-Content $config -Encoding utf8NoBOM
        node node_modules/@tauri-apps/cli/tauri.js build --config $config
    } else {
        Write-Host 'Unsigned Windows release. SmartScreen warnings expected.'
        npm run desktop:build
    }
    if ($LASTEXITCODE) { throw 'Desktop build failed' }
    $bundle = 'src-tauri/target/release/bundle/nsis'
    $installer = Get-Item "$bundle/*-setup.exe"
    if (@($installer).Count -ne 1) { throw 'Unexpected installer count' }
    $files = foreach ($file in @((Get-Item 'src-tauri/target/release/rhizomaybor-desktop.exe'), $installer)) {
        $signature = Get-AuthenticodeSignature $file.FullName
        if ($cert) {
            if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Thumbprint -ne $cert.Thumbprint -or !$signature.TimeStamperCertificate) {
                throw 'Invalid Authenticode signature or timestamp'
            }
        } elseif ($signature.Status -ne 'NotSigned') { throw 'Unexpected signature' }
        @{name=$file.Name; sha256=(Get-FileHash $file.FullName).Hash; authenticode=$signature.Status.ToString()}
    }
    @{sha=$env:GITHUB_SHA; files=$files; mode='currentUser'} | ConvertTo-Json -Depth 5 |
        Set-Content "$bundle/windows-manifest.json" -Encoding utf8NoBOM
    "signature=$($signature.Status)" >> $env:GITHUB_OUTPUT
} finally {
    if ($cert) { Remove-Item -LiteralPath "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey }
}
