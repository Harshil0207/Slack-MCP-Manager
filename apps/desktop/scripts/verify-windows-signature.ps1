param(
    [Parameter(Mandatory)][string]$Path,
    [switch]$AllowTrustedVendor
)
$ErrorActionPreference = 'Stop'
$signature = Get-AuthenticodeSignature -LiteralPath $Path
if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode') {
    throw "Windows could not validate the embedded signature on $Path ($($signature.Status))."
}
if (!$AllowTrustedVendor -and (!$env:WINDOWS_SIGNING_SUBJECT -or $signature.SignerCertificate.Subject -ne $env:WINDOWS_SIGNING_SUBJECT)) {
    throw "Unexpected signing publisher on $Path."
}
if (!$signature.TimeStamperCertificate) {
    throw "Missing trusted timestamp on $Path."
}
Write-Host "Verified $Path signed by $($signature.SignerCertificate.Subject)."
