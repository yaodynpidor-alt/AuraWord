# Windows-only inspection of one artifact; prints ONE JSON object to stdout. Nothing is guessed: unreadable data is reported as null.
#   pwsh -File scripts/win/inspect-artifact.ps1 -Path <file> -Kind exe|nsis|msi
param([Parameter(Mandatory)][string]$Path, [Parameter(Mandatory)][ValidateSet("exe", "nsis", "msi")][string]$Kind)
$ErrorActionPreference = "Stop"
$r = [ordered]@{ path = $Path; kind = $Kind }
if ($Kind -ne "msi") {
  $vi = (Get-Item $Path).VersionInfo
  $r.versionInfo = [ordered]@{ ProductName = $vi.ProductName; FileDescription = $vi.FileDescription; ProductVersion = $vi.ProductVersion; FileVersion = $vi.FileVersion; CompanyName = $vi.CompanyName; LegalCopyright = $vi.LegalCopyright }
}
$sig = Get-AuthenticodeSignature -FilePath $Path
$r.authenticode = [ordered]@{ status = [string]$sig.Status; signer = $(if ($sig.SignerCertificate) { $sig.SignerCertificate.Subject } else { $null }); timestamped = [bool]$sig.TimeStamperCertificate }
if ($Kind -eq "msi") {
  $installer = New-Object -ComObject WindowsInstaller.Installer
  $db = $installer.GetType().InvokeMember("OpenDatabase", "InvokeMethod", $null, $installer, @((Resolve-Path $Path).Path, 0))
  function Get-MsiProperty([string]$name) {
    $view = $db.GetType().InvokeMember("OpenView", "InvokeMethod", $null, $db, @("SELECT Value FROM Property WHERE Property='$name'"))
    $view.GetType().InvokeMember("Execute", "InvokeMethod", $null, $view, $null) | Out-Null
    $rec = $view.GetType().InvokeMember("Fetch", "InvokeMethod", $null, $view, $null)
    $v = $null
    if ($rec) { $v = $rec.GetType().InvokeMember("StringData", "GetProperty", $null, $rec, 1) }
    $view.GetType().InvokeMember("Close", "InvokeMethod", $null, $view, $null) | Out-Null
    return $v
  }
  $props = [ordered]@{}
  foreach ($n in "ProductName", "ProductVersion", "Manufacturer", "ProductCode", "UpgradeCode") { $props[$n] = Get-MsiProperty $n }
  $r.msiProperties = $props
  $summary = $db.GetType().InvokeMember("SummaryInformation", "GetProperty", $null, $db, @(0))
  $r.msiTemplate = $summary.GetType().InvokeMember("Property", "GetProperty", $null, $summary, @(7))   # e.g. "x64;1033"
}
$r | ConvertTo-Json -Depth 6 -Compress
