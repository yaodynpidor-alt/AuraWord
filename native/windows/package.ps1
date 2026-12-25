[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$ExePath,
    [Parameter(Mandatory = $true)][string]$OutputDir,
    [Parameter(Mandatory = $true)][string]$Commit,
    [Parameter(Mandatory = $true)][string]$SourceFingerprint,
    [Parameter(Mandatory = $true)][string]$Toolchain,
    [Parameter(Mandatory = $true)][string]$TestSummary,
    [string]$RuntimeSummary = "Windows runtime smoke test: NOT RUN; cross-build/compile evidence is not runtime verification."
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($Commit -notmatch '^[0-9a-fA-F]{40}$') { throw "Commit must be a full 40-character SHA." }
if ($SourceFingerprint -notmatch '^[0-9a-fA-F]{64}$') { throw "Source fingerprint must be a SHA-256 hex digest." }
if (-not (Test-Path -LiteralPath $ExePath -PathType Leaf)) { throw "Source EXE not found: $ExePath" }

$sourceExe = [System.IO.Path]::GetFullPath($ExePath)
$sourceHash = (Get-FileHash -LiteralPath $sourceExe -Algorithm SHA256).Hash.ToLowerInvariant()
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
$outputFull = [System.IO.Path]::GetFullPath($OutputDir)
$standaloneExe = Join-Path $outputFull 'AuraWord.exe'
$readmePath = Join-Path $outputFull 'README.txt'
$verificationPath = Join-Path $outputFull 'VERIFICATION.txt'
$provenancePath = Join-Path $outputFull 'PROVENANCE.txt'
$zipPath = Join-Path $outputFull 'AuraWord-Windows-x64.zip'

if ($sourceExe -ne $standaloneExe) { Copy-Item -LiteralPath $sourceExe -Destination $standaloneExe -Force }
$standaloneHash = (Get-FileHash -LiteralPath $standaloneExe -Algorithm SHA256).Hash.ToLowerInvariant()
if ($standaloneHash -ne $sourceHash) { throw 'Standalone EXE differs from the supplied build output.' }

$readme = @"
AuraWord Desktop — Windows x64

Launch
------
Extract AuraWord-Windows-x64.zip or use AuraWord.exe directly, then double-click
AuraWord.exe in Windows. The application uses its own Win32 window. It does not
require Node.js, Python, a browser, localhost, or a development server for
ordinary use. Windows system Direct2D/DirectWrite/GDI libraries are required.

Source provenance
-----------------
Source commit: $Commit
Native source fingerprint: $SourceFingerprint
Toolchain: $Toolchain

The exact build and verification boundaries are recorded in VERIFICATION.txt
and PROVENANCE.txt. A successful compile or cross-build is not, by itself, a
Windows runtime launch or Microsoft Word parity claim.
"@

$verification = @"
AuraWord Windows x64 verification

Source commit: $Commit
Native source fingerprint: $SourceFingerprint
Toolchain: $Toolchain
Build/test summary: $TestSummary
Runtime summary: $RuntimeSummary
EXE SHA256: $sourceHash

The ZIP contains AuraWord.exe, README.txt, and VERIFICATION.txt. The packaging
step verifies that the EXE entry in the ZIP is byte-identical to the standalone
EXE. See PROVENANCE.txt (outside the ZIP) for the ZIP hash and provenance.
"@

$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($readmePath, $readme + "`n", $utf8)
[System.IO.File]::WriteAllText($verificationPath, $verification + "`n", $utf8)

Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
$archive = [System.IO.Compression.ZipFile]::Open(
    $zipPath,
    [System.IO.Compression.ZipArchiveMode]::Create)
try {
    $fixedTime = [System.DateTimeOffset]::new(1980, 1, 1, 0, 0, 0, [System.TimeSpan]::Zero)
    foreach ($name in @('AuraWord.exe', 'README.txt', 'VERIFICATION.txt')) {
        $path = Join-Path $outputFull $name
        $entry = $archive.CreateEntry($name, [System.IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime = $fixedTime
        $inputStream = [System.IO.File]::OpenRead($path)
        $entryStream = $entry.Open()
        try {
            $inputStream.CopyTo($entryStream)
        }
        finally {
            $entryStream.Dispose()
            $inputStream.Dispose()
        }
    }
}
finally {
    $archive.Dispose()
}

function Get-StreamHash {
    param([System.IO.Stream]$Stream)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hash = $sha.ComputeHash($Stream)
        return ([System.BitConverter]::ToString($hash)).Replace('-', '').ToLowerInvariant()
    }
    finally {
        $sha.Dispose()
    }
}

$readArchive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
    if ($readArchive.Entries.Count -ne 3) { throw 'Unexpected ZIP entry count.' }
    foreach ($name in @('AuraWord.exe', 'README.txt', 'VERIFICATION.txt')) {
        if ($null -eq $readArchive.GetEntry($name)) { throw "ZIP is missing $name" }
    }
    $entry = $readArchive.GetEntry('AuraWord.exe')
    $entryStream = $entry.Open()
    $memory = New-Object System.IO.MemoryStream
    try {
        $entryStream.CopyTo($memory)
        $memory.Position = 0
        $zipExeHash = Get-StreamHash $memory
    }
    finally {
        $memory.Dispose()
        $entryStream.Dispose()
    }
}
finally {
    $readArchive.Dispose()
}
if ($zipExeHash -ne $standaloneHash) { throw 'ZIP EXE does not match the standalone EXE.' }

$zipHash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
$provenance = @"
Source commit: $Commit
Native source fingerprint: $SourceFingerprint
Toolchain: $Toolchain
Build/test summary: $TestSummary
Runtime summary: $RuntimeSummary
EXE SHA256: $standaloneHash
ZIP SHA256: $zipHash
"@
[System.IO.File]::WriteAllText($provenancePath, $provenance + "`n", $utf8)

[PSCustomObject]@{
    Commit = $Commit
    SourceFingerprint = $SourceFingerprint
    Exe = $standaloneExe
    ExeSHA256 = $standaloneHash
    Zip = $zipPath
    ZipSHA256 = $zipHash
} | Format-List
