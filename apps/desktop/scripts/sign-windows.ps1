param([Parameter(Mandatory)][string]$Path)
$ErrorActionPreference = 'Stop'
# Retain upstream signatures on shipped native libraries. A broken signature
# should fail the release before the publisher signs anything over it.
if ([IO.Path]::GetExtension($Path) -in '.dll','.node') {
    $existing = Get-AuthenticodeSignature -LiteralPath $Path
    if ($existing.Status -ne 'NotSigned') {
        & "$PSScriptRoot/verify-windows-signature.ps1" -Path $Path -AllowTrustedVendor
        return
    }
}
Import-Module ArtifactSigning -RequiredVersion 0.1.22

$options = @{
    Endpoint = $env:WINDOWS_SIGNING_ENDPOINT
    CodeSigningAccountName = $env:WINDOWS_SIGNING_ACCOUNT
    CertificateProfileName = $env:WINDOWS_SIGNING_PROFILE
    Files = (Get-Item -LiteralPath $Path).FullName
    FileDigest = 'SHA256'
    TimestampRfc3161 = 'http://timestamp.acs.microsoft.com'
    TimestampDigest = 'SHA256'
}
Invoke-ArtifactSigning @options
& "$PSScriptRoot/verify-windows-signature.ps1" -Path $Path
