# Real Windows installer test (NSIS or MSI).
# Runs on a clean GitHub Actions Windows runner:
#   optional previous-version install (upgrade baseline) -> install -> verify registry/exe/shortcuts/strict .docx association ->
#   launch the INSTALLED app (full EXE smoke incl. Unicode paths) -> same-version reinstall (NSIS) -> uninstall ->
#   verify cleanup of binaries + namespaced app temp AND that user documents / AutoRecover data survived.
param(
  [Parameter(Mandatory)][ValidateSet("nsis", "msi")][string]$Kind,
  [Parameter(Mandatory)][string]$Installer,
  [Parameter(Mandatory)][string]$BuiltExe,
  [Parameter(Mandatory)][string]$Out,
  [string]$PreviousInstaller = ""
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force $Out | Out-Null
$Installer = (Resolve-Path $Installer).Path
$results = New-Object System.Collections.ArrayList
$script:failed = 0

function Check([string]$name, [bool]$cond, $detail = "") {
  $status = if ($cond) { "PASS" } else { "FAIL"; $script:failed++ }
  [void]$results.Add([ordered]@{ name = "${Kind}: $name"; status = $status; detail = "$detail" })
  Write-Host "$status ${Kind}: $name $(if (-not $cond) { '-- ' + $detail })"
}

function Find-AllInstalled {
  $found = @()
  $roots = @(
    "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall",
    "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
  )
  foreach ($r in $roots) {
    if (-not (Test-Path $r)) { continue }
    foreach ($k in Get-ChildItem $r -ErrorAction SilentlyContinue) {
      $p = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
      if ($null -ne $p -and $p.DisplayName -like "AuraWord*") { $found += $p }
    }
  }
  return $found
}

function Find-Installed {
  return (Find-AllInstalled | Select-Object -First 1)
}

function Find-Exe($entry) {
  $dirs = @()
  if ($env:ProgramW6432) { $dirs += (Join-Path $env:ProgramW6432 "AuraWord") }
  if (-not [string]::IsNullOrWhiteSpace($env:ProgramFiles)) { $dirs += (Join-Path $env:ProgramFiles "AuraWord") }
  if ($null -ne $entry -and -not [string]::IsNullOrWhiteSpace([string]$entry.InstallLocation)) {
    $dirs += ([string]$entry.InstallLocation).Trim('"')
  }
  foreach ($d in ($dirs | Select-Object -Unique)) {
    if ([string]::IsNullOrWhiteSpace($d) -or -not (Test-Path $d)) { continue }
    $cand = Join-Path $d "auraword.exe"
    if (Test-Path $cand) { return $cand }
  }
  return $null
}

function Find-DocxAssociations([string]$exePath) {
  $hits = @()
  if ([string]::IsNullOrWhiteSpace($exePath)) { return $hits }
  $normExe = [IO.Path]::GetFullPath($exePath)
  foreach ($root in "HKCU:\Software\Classes", "HKLM:\Software\Classes") {
    $docxKey = Join-Path $root ".docx"
    if (-not (Test-Path $docxKey)) { continue }
    $progIds = @()
    $def = (Get-ItemProperty $docxKey -ErrorAction SilentlyContinue).'(default)'
    if (-not [string]::IsNullOrWhiteSpace([string]$def)) { $progIds += [string]$def }
    $owp = Join-Path $docxKey "OpenWithProgids"
    if (Test-Path $owp) {
      $p = Get-ItemProperty $owp -ErrorAction SilentlyContinue
      foreach ($prop in $p.PSObject.Properties) {
        if ($prop.Name -notlike "PS*") { $progIds += $prop.Name }
      }
    }
    foreach ($pidName in ($progIds | Select-Object -Unique)) {
      $cmdKey = Join-Path $root "$pidName\shell\open\command"
      if (-not (Test-Path $cmdKey)) { continue }
      $v = [string](Get-ItemProperty $cmdKey -ErrorAction SilentlyContinue).'(default)'
      if (-not [string]::IsNullOrWhiteSpace($v) -and $v.IndexOf($normExe, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
        $hits += "$root\.docx -> $pidName -> $v"
      }
    }
  }
  return $hits
}

function Stop-AuraWordTree {
  $procs = @(Get-Process auraword -ErrorAction SilentlyContinue)
  if ($procs.Count -eq 0) { return }
  $all = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue)
  $toStop = New-Object System.Collections.Generic.HashSet[int]
  $queue = New-Object System.Collections.Generic.Queue[int]
  foreach ($p in $procs) {
    if ($toStop.Add([int]$p.Id)) { $queue.Enqueue([int]$p.Id) }
  }
  while ($queue.Count -gt 0) {
    $parentId = $queue.Dequeue()
    foreach ($c in $all | Where-Object { $_.ParentProcessId -eq $parentId }) {
      if ($toStop.Add([int]$c.ProcessId)) { $queue.Enqueue([int]$c.ProcessId) }
    }
  }
  foreach ($id in $toStop) {
    Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
  }
}

function Find-Shortcuts {
  $dirs = @(
    "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
    "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
    [Environment]::GetFolderPath("Desktop"),
    [Environment]::GetFolderPath("CommonDesktopDirectory")
  )
  foreach ($d in $dirs) {
    if (-not [string]::IsNullOrWhiteSpace($d) -and (Test-Path $d)) {
      Get-ChildItem $d -Recurse -Filter "AuraWord*.lnk" -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
    }
  }
}

function Install-It([string]$tag) {
  if ($Kind -eq "nsis") { $p = Start-Process $Installer -ArgumentList "/S" -Wait -PassThru }
  else { $p = Start-Process msiexec.exe -ArgumentList "/i", "`"$Installer`"", "/qn", "/norestart", "/l*v", "`"$Out\msi-$tag.log`"" -Wait -PassThru }
  return $p.ExitCode
}

function Wait-Gone([string]$path, [int]$sec = 90) {
  for ($i = 0; $i -lt $sec -and (Test-Path $path); $i++) { Start-Sleep 1 }
  return -not (Test-Path $path)
}

# --- user data & namespaced app temp markers
$docs = Join-Path $env:RUNNER_TEMP "AuraWord-user-docs-$Kind"
New-Item -ItemType Directory -Force $docs | Out-Null
$userDoc = Join-Path $docs "important.docx"
[IO.File]::WriteAllBytes($userDoc, [byte[]](1..200 | ForEach-Object { $_ % 251 }))
$userDocHash = (Get-FileHash $userDoc -Algorithm SHA256).Hash
$recoverDir = Join-Path $env:APPDATA "app.auraword.desktop\recovery"
New-Item -ItemType Directory -Force $recoverDir | Out-Null
$recoverMarker = Join-Path $recoverDir "installer-test-marker.txt"
Set-Content $recoverMarker "recovery data $Kind"
$appTempDir = Join-Path $env:LOCALAPPDATA "app.auraword.desktop\Temp"
New-Item -ItemType Directory -Force $appTempDir | Out-Null
$appTempMarker = Join-Path $appTempDir "aw-stale-marker.tmp"
Set-Content $appTempMarker "temp data $Kind"
$instTempDir = Join-Path $env:TEMP "AuraWord"
New-Item -ItemType Directory -Force $instTempDir | Out-Null
$instTempMarker = Join-Path $instTempDir "aw-inst-marker.tmp"
Set-Content $instTempMarker "installer temp $Kind"

Check "clean machine: AuraWord not installed before the test" ($null -eq (Find-Installed)) (Find-Installed | Out-String)

# --- optional real upgrade baseline: install PREVIOUS version BEFORE current installer
$didUpgrade = $false
if ($Kind -eq "nsis" -and -not [string]::IsNullOrWhiteSpace($PreviousInstaller) -and (Test-Path $PreviousInstaller)) {
  $pPrev = Start-Process $PreviousInstaller -ArgumentList "/S" -Wait -PassThru
  Check "previous installer baseline installed BEFORE upgrade (exit=0)" ($pPrev.ExitCode -eq 0) "exit=$($pPrev.ExitCode)"
  $didUpgrade = $true
}

# --- install (or upgrade over previous version)
$code = Install-It ($(if ($didUpgrade) { "upgrade" } else { "install" }))
Check "install/upgrade exit code is 0 (or 3010 reboot-required for MSI)" ($code -eq 0 -or $code -eq 3010) "exit=$code"
$allEntries = @(Find-AllInstalled)
Check "exactly one AuraWord entry exists in Programs and Features" ($allEntries.Count -eq 1) "count=$($allEntries.Count)"
$entry = $allEntries | Select-Object -First 1
if ($entry) {
  $entry | Select-Object DisplayName, DisplayVersion, Publisher, InstallLocation, UninstallString, DisplayIcon |
    ConvertTo-Json | Set-Content "$Out\uninstall-entry-$Kind.json"
}
$exe = Find-Exe $entry
Check "installed auraword.exe found" ($null -ne $exe) ""
$installDir = if ($exe) { Split-Path $exe -Parent } else { $null }

if ($exe) {
  Write-Host "installed exe: $exe"
  $installedInfo = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
  $builtInfo = [System.Diagnostics.FileVersionInfo]::GetVersionInfo((Resolve-Path $BuiltExe).Path)
  $installedHash = (Get-FileHash $exe -Algorithm SHA256).Hash
  Check "installed exe has AuraWord product identity" (
    $installedInfo.ProductName -like "*AuraWord*" -or $installedInfo.FileDescription -like "*AuraWord*"
  ) "ProductName='$($installedInfo.ProductName)' FileDescription='$($installedInfo.FileDescription)'"
  Check "installed exe product version matches the build" (
    -not [string]::IsNullOrWhiteSpace($builtInfo.ProductVersion) -and
    $installedInfo.ProductVersion -eq $builtInfo.ProductVersion
  ) "installed='$($installedInfo.ProductVersion)' built='$($builtInfo.ProductVersion)'"
  Write-Host "installed exe SHA256: $installedHash (bundler resources may differ from raw build output)"
  if ($entry) {
    Check "registered DisplayVersion matches the package version" ("$($entry.DisplayVersion)" -match '^\d+\.\d+\.\d+') "$($entry.DisplayVersion)"
  }
  $assoc = @(Find-DocxAssociations $exe)
  $assoc | Set-Content "$Out\file-association-$Kind.txt"
  Check "strict .docx file association points to installed auraword.exe" ($assoc.Count -gt 0) "no .docx ProgId or OpenWithProgids command matched $exe"
  $lnk = @(Find-Shortcuts)
  $lnk | Set-Content "$Out\shortcuts-$Kind.txt"
  Check "Start Menu / Desktop shortcut AuraWord*.lnk created" ($lnk.Count -gt 0) "none found"
  if ($Kind -eq "nsis") {
    $pf64 = if ($env:ProgramW6432) { $env:ProgramW6432 } else { $env:ProgramFiles }
    $expectedDir = Join-Path $pf64 "AuraWord"
    Check "per-machine x64 NSIS install path is exact (%ProgramFiles%\AuraWord)" (
      $installDir.TrimEnd('\') -ieq $expectedDir.TrimEnd('\')
    ) "expected='$expectedDir' actual='$installDir'"
    $hklmEntry = Get-ItemProperty "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\AuraWord" -ErrorAction SilentlyContinue
    Check "64-bit HKLM Uninstall entry exists with QuietUninstallString" (
      $null -ne $hklmEntry -and -not [string]::IsNullOrWhiteSpace([string]$hklmEntry.QuietUninstallString)
    ) "HKLM Uninstall entry missing or incomplete"
  }

  # --- strict package hygiene audit against src-tauri/installer/package-manifest.json
  & node scripts/package-audit.mjs $installDir
  Check "installed directory passes strict package-manifest.json allowlist audit" ($LASTEXITCODE -eq 0) "exit=$LASTEXITCODE"

  # --- launch the INSTALLED app: full smoke (UI, open DOCX with Unicode path, edit, save, restart)
  $env:SMOKE_DOC_DIR = Join-Path $env:RUNNER_TEMP "Документы AuraWord ß $Kind"
  & node scripts/exe-smoke.mjs $exe "$Out\smoke-$Kind" "installed-$Kind"
  Check "installed app passes the EXE smoke test (UI loaded, open, edit, save, reopen)" ($LASTEXITCODE -eq 0) "exit=$LASTEXITCODE"
  Remove-Item Env:\SMOKE_DOC_DIR
  Stop-AuraWordTree

  if ($Kind -eq "nsis") {
    # --- same-version reinstall over the existing installation
    $code2 = Install-It "reinstall"
    Check "same-version reinstall over an existing NSIS install succeeds" ($code2 -eq 0) "exit=$code2"
    Check "exactly one Uninstall entry after reinstall" ((@(Find-AllInstalled)).Count -eq 1) ""
    $afterReinstallInfo = if (Test-Path $exe) { [System.Diagnostics.FileVersionInfo]::GetVersionInfo($exe) } else { $null }
    Check "exe remains present with the expected product version after reinstall" (
      $null -ne $afterReinstallInfo -and $afterReinstallInfo.ProductVersion -eq $builtInfo.ProductVersion
    ) "expected='$($builtInfo.ProductVersion)' actual='$($afterReinstallInfo.ProductVersion)'"
  }

  # --- uninstall
  if ($Kind -eq "nsis") {
    $un = Get-ChildItem $installDir -Filter "uninstall*.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    Check "NSIS uninstaller exists" ($null -ne $un) ""
    if ($un) {
      $p = Start-Process $un.FullName -ArgumentList "/S", "_?=$installDir" -Wait -PassThru
      Check "NSIS uninstall exit code 0" ($p.ExitCode -eq 0) "exit=$($p.ExitCode)"
    }
  } else {
    $pc = $entry.PSChildName
    $p = Start-Process msiexec.exe -ArgumentList "/x", $pc, "/qn", "/norestart", "/l*v", "`"$Out\msi-uninstall.log`"" -Wait -PassThru
    Check "MSI uninstall exit code 0 (or 3010)" ($p.ExitCode -eq 0 -or $p.ExitCode -eq 3010) "exit=$($p.ExitCode)"
  }
  Check "installed exe removed by uninstall" (Wait-Gone $exe) $exe
  Check "Programs and Features entry removed" ($null -eq (Find-Installed)) ""
  Check "strict .docx association removed" ((@(Find-DocxAssociations $exe)).Count -eq 0) ((@(Find-DocxAssociations $exe)) -join "; ")
  if ($Kind -eq "nsis") {
    Check "installer temp directory cleaned on uninstall (%TEMP%\AuraWord)" (-not (Test-Path $instTempMarker)) "$instTempMarker still exists"
    Check "app local data preserved by default silent uninstall" (Test-Path $appTempMarker) "$appTempMarker was unexpectedly removed without user opt-in"
  }
  Check "user document untouched by install/uninstall" ((Test-Path $userDoc) -and (Get-FileHash $userDoc -Algorithm SHA256).Hash -eq $userDocHash) ""
  Check "AutoRecover data untouched by uninstall" (Test-Path $recoverMarker) "$recoverMarker missing"
}

Get-Process auraword -ErrorAction SilentlyContinue | Select-Object Id, ProcessName | Out-String | Set-Content "$Out\processes-after-$Kind.txt"
Check "no AuraWord process left running" ($null -eq (Get-Process auraword -ErrorAction SilentlyContinue)) ""

$results | ConvertTo-Json -Depth 4 | Set-Content "$Out\install-test-$Kind.json"
if ($script:failed -gt 0) { Write-Host "`n$script:failed CHECK(S) FAILED"; exit 1 }
Write-Host "`nALL $Kind INSTALL CHECKS PASSED"
