[CmdletBinding()]
param(
    [string]$Commit = "HEAD"
)

# Hash the Git tree entries for native sources, excluding generated dist files.
# The fingerprint is stored under native/dist, so excluding dist avoids a
# self-referential hash when the provenance file is updated.
$lines = @(& git ls-tree -r $Commit -- native)
if ($LASTEXITCODE -ne 0) { throw "git ls-tree failed for $Commit" }
$lines = @($lines | Where-Object { $_ -notmatch 'native/dist/' })
$text = ($lines -join "`n") + "`n"
$bytes = [System.Text.Encoding]::UTF8.GetBytes($text)
$sha = [System.Security.Cryptography.SHA256]::Create()
try {
    $hash = $sha.ComputeHash($bytes)
    return ([System.BitConverter]::ToString($hash)).Replace('-', '').ToLowerInvariant()
}
finally {
    $sha.Dispose()
}
