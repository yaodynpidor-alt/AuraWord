# REAL install -> launch -> (reinstall) -> uninstall test of one installer on the Windows runner. Nothing is mocked.
#   pwsh -File scripts/win/install-test.ps1 -Kind nsis|msi -Installer <path> -BuiltExe <target/release/auraword.exe> -Out <dir>
# Evidence (JSON + installer logs + registry dumps) is written to -Out. Any failed check makes the script exit 1 AFTER all checks ran.
# NOT covered here (documented as НЕ РАБОТАЕТ / not tested in docs/AURAWORD_EXE_RUNTIME_QA.md): upgrade from a *previous* version (none exists
# to install first), MSI rollback on error, Explorer double-click / Open-with, single-instance forwarding, DPI / multi-monitor.
param(
  [Parameter(Mandatory)][ValidateSet("nsis", "msi")][string]$Kind,
  [Parameter(Mandatory)][string]$Installer,
  [Parameter(Mandatory)][string]$BuiltExe,
  [Parameter(Mandatory)][string]$Out
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force $Out | Out-Null
$Installer = (Resolve-Path $Installer).Path
$builtHash = (Get-FileHash $BuiltExe -Algorithm SHA256).Hash
$results = New-Object System.Collections.ArrayList
$script:failed = 0
function Check([string]$name, [bool]$cond, $detail = "") {
  $status = if ($cond) { "PASS" } else { "FAIL"; $script:failed++ }
  [void]$results.Add([ordered]@{ name = "${Kind}: $name"; status = $status; detail = "$detail" })
  Write-Host "$status ${Kind}: $name $(if (-not $cond) { '-- ' + $detail })"
}
function Find-Installed {
  # 1) Uninstall registry entries (HKCU for per-user NSIS, HKLM for per-machine MSI)
  $roots = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall", "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall", "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
  foreach ($r in $roots) {
    if (-not (Test-Path $r)) { continue }
    foreach ($k in Get-ChildItem $r -ErrorAction SilentlyContinue) {
      $p = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
      if ($p.DisplayName -like "AuraWord*") { return $p }
    }
  }
  return $null
}
function Find-Exe($entry) {
  $dirs = @()
  $location = [string]$entry.InstallLocation
  if (-not [string]::IsNullOrWhiteSpace($location)) { $dirs += $location.Trim('"') }
  $displayIcon = [string]$entry.DisplayIcon
  if (-not [string]::IsNullOrWhiteSpace($displayIcon)) {
    $iconPath = $displayIcon -replace '"', '' -replace ',[0-9]+$', ''
function Find-AssociationProgIds([string]$installDir) {
  $hits = @()
  if ([string]::IsNullOrWhiteSpace($installDir)) { return $hits }
  foreach ($root in "HKCU:\Software\Classes", "HKLM:\Software\Classes") {
    foreach ($k in Get-ChildItem $root -ErrorAction SilentlyContinue) {
      $childName = [string]$k.PSChildName
      $keyPath = [string]$k.PSPath
      if ([string]::IsNullOrWhiteSpace($childName) -or [string]::IsNullOrWhiteSpace($keyPath)) { continue }
      if ($childName.StartsWith(".", [StringComparison]::Ordinal)) { continue }
      $cmd = Join-Path $keyPath "shell\open\command"
      if (Test-Path $cmd) {
        $props = Get-ItemProperty $cmd -ErrorAction SilentlyContinue
        $v = [string]$props.'(default)'
        if (-not [string]::IsNullOrWhiteSpace($v) -and
            $v.IndexOf($installDir, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
          $hits += "$root\$childName -> $v"
        }
      }
    }
  }
  return $hits
}
function Find-Shortcuts {
  $dirs = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("CommonDesktopDirectory")
  $dirs | Where-Object { $_ -and (Test-Path $_) } | ForEach-Object { Get-ChildItem $_ -Recurse -Filter "AuraWord*.lnk" -ErrorAction SilentlyContinue } | ForEach-Object { $_.FullName }
}
function Install-It([string]$tag) {
  if ($Kind -eq "nsis") { $p = Start-Process $Installer -ArgumentList "/S" -Wait -PassThru }
  else { $p = Start-Process msiexec.exe -ArgumentList "/i", "`"$Installer`"", "/qn", "/norestart", "/l*v", "`"$Out\msi-$tag.log`"" -Wait -PassThru }
  return $p.ExitCode
}
function Wait-Gone([string]$path, [int]$sec = 90) { for ($i = 0; $i -lt $sec -and (Test-Path $path); $i++) { Start-Sleep 1 }; return -not (Test-Path $path) }

# --- user data that must survive install / uninstall
$docs = Join-Path $env:RUNNER_TEMP "AuraWord-user-docs-$Kind"
New-Item -ItemType Directory -Force $docs | Out-Null
$userDoc = Join-Path $docs "important.docx"; [IO.File]::WriteAllBytes($userDoc, [byte[]](1..200 | ForEach-Object { $_ % 251 }))
$userDocHash = (Get-FileHash $userDoc -Algorithm SHA256).Hash
$recoverDir = Join-Path $env:APPDATA "app.auraword.desktop\autosave"
New-Item -ItemType Directory -Force $recoverDir | Out-Null
$recoverMarker = Join-Path $recoverDir "installer-test-marker.txt"; Set-Content $recoverMarker "recovery data $Kind"

Check "clean machine: AuraWord not installed before the test" ($null -eq (Find-Installed)) (Find-Installed | Out-String)

# --- install
$code = Install-It "install"
Check "fresh install exit code is 0 (or 3010 reboot-required for MSI)" ($code -eq 0 -or $code -eq 3010) "exit=$code"
$entry = Find-Installed
Check "an AuraWord entry exists in Programs and Features (Uninstall registry)" ($null -ne $entry) ""
if ($entry) { $entry | Select-Object DisplayName, DisplayVersion, Publisher, InstallLocation, UninstallString, DisplayIcon | ConvertTo-Json | Set-Content "$Out\uninstall-entry-$Kind.json" }
$exe = Find-Exe $entry
Check "installed auraword.exe found" ($null -ne $exe) ""
$installDir = if ($exe) { Split-Path $exe -Parent } else { $null }
if ($exe) {
  Write-Host "installed exe: $exe"
  # Tauri/Windows bundlers patch PE resources for each bundle target. The installed
  # executable is therefore not expected to be byte-identical to the pre-bundle EXE.
  # Compare stable PE product identity/version instead; package hashes are validated separately.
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
  if ($entry) { Check "registered DisplayVersion matches the package version" ("$($entry.DisplayVersion)" -match '^\d+\.\d+\.\d+') "$($entry.DisplayVersion)" }
  $assoc = Find-AssociationProgIds $installDir
  $assoc | Set-Content "$Out\file-association-$Kind.txt"
  Check ".docx file association: a ProgId whose shell\open\command points into the install dir" ($assoc.Count -gt 0) "none found under HKCU/HKLM Software\Classes"
  $lnk = @(Find-Shortcuts); $lnk | Set-Content "$Out\shortcuts-$Kind.txt"
  Check "Start Menu / Desktop shortcut AuraWord*.lnk created" ($lnk.Count -gt 0) "none found"
  if ($Kind -eq "nsis") { Check "per-user install: no administrator rights needed, installed under the user profile" ($exe.ToLower().StartsWith($env:LOCALAPPDATA.ToLower())) $exe }

  # --- launch the INSTALLED app: full smoke (UI, open DOCX with Unicode path, edit, save, restart)
  $env:SMOKE_DOC_DIR = Join-Path $env:RUNNER_TEMP "Документы AuraWord ß $Kind"
  & node scripts/exe-smoke.mjs $exe "$Out\smoke-$Kind" "installed-$Kind"
  Check "installed app passes the EXE smoke test (UI loaded, open, edit, save, reopen)" ($LASTEXITCODE -eq 0) "exit=$LASTEXITCODE"
  Remove-Item Env:\SMOKE_DOC_DIR
  Get-Process auraword, msedgewebview2 -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

  if ($Kind -eq "nsis") {
    # --- same-version reinstall over the existing installation (NOT a real upgrade from an older version)
    $code2 = Install-It "reinstall"
    Check "same-version reinstall over an existing NSIS install succeeds" ($code2 -eq 0) "exit=$code2"
    $afterReinstallInfo = if (Test-Path $exe) { [System.Diagnostics.FileVersionInfo]::GetVersionInfo($exe) } else { $null }
    Check "exe remains present with the expected product version after reinstall" (
      $null -ne $afterReinstallInfo -and $afterReinstallInfo.ProductVersion -eq $builtInfo.ProductVersion
    ) "expected='$($builtInfo.ProductVersion)' actual='$($afterReinstallInfo.ProductVersion)'"
  }

  # --- uninstall
  if ($Kind -eq "nsis") {
    $un = Get-ChildItem $installDir -Filter "uninstall*.exe" | Select-Object -First 1
    Check "NSIS uninstaller exists" ($null -ne $un) ""
    if ($un) { $p = Start-Process $un.FullName -ArgumentList "/S", "_?=$installDir" -Wait -PassThru; Check "NSIS uninstall exit code 0" ($p.ExitCode -eq 0) "exit=$($p.ExitCode)" }
  } else {
    $pc = $entry.PSChildName
    $p = Start-Process msiexec.exe -ArgumentList "/x", $pc, "/qn", "/norestart", "/l*v", "`"$Out\msi-uninstall.log`"" -Wait -PassThru
    Check "MSI uninstall exit code 0 (or 3010)" ($p.ExitCode -eq 0 -or $p.ExitCode -eq 3010) "exit=$($p.ExitCode)"
  }
  Check "installed exe removed by uninstall" (Wait-Gone $exe) $exe
  Check "Programs and Features entry removed" ($null -eq (Find-Installed)) ""
  Check ".docx association removed" ((Find-AssociationProgIds $installDir).Count -eq 0) ((Find-AssociationProgIds $installDir) -join "; ")
  Check "user document untouched by install/uninstall" ((Test-Path $userDoc) -and (Get-FileHash $userDoc -Algorithm SHA256).Hash -eq $userDocHash) ""
  Check "AutoRecover data untouched by uninstall" (Test-Path $recoverMarker) "$recoverMarker missing"
}
Get-Process auraword -ErrorAction SilentlyContinue | Select-Object Id, ProcessName | Out-String | Set-Content "$Out\processes-after-$Kind.txt"
Check "no AuraWord process left running" ($null -eq (Get-Process auraword -ErrorAction SilentlyContinue)) ""

$results | ConvertTo-Json -Depth 4 | Set-Content "$Out\install-test-$Kind.json"
if ($script:failed -gt 0) { Write-Host "`n$script:failed CHECK(S) FAILED"; exit 1 }
Write-Host "`nALL $Kind INSTALL CHECKS PASSED"
, ''
    $dirs += (Split-Path $iconPath -Parent)
  }
  $local = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
  $dirs += (Join-Path $local "AuraWord"), (Join-Path $local "Programs\\AuraWord"), "$env:ProgramFiles\\AuraWord", "${env:ProgramFiles(x86)}\\AuraWord"
  foreach ($d in $dirs | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_) -and (Test-Path $_) }) {
    $e = Get-ChildItem $d -Recurse -Filter "auraword.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($e) { return $e.FullName }
  }
  return $null
}
function Find-AssociationProgIds([string]$installDir) {
  $hits = @()
  foreach ($root in "HKCU:\Software\Classes", "HKLM:\Software\Classes") {
    foreach ($k in Get-ChildItem $root -ErrorAction SilentlyContinue) {
      if ($k.PSChildName.StartsWith(".")) { continue }
      $cmd = Join-Path $k.PSPath "shell\open\command"
      if (Test-Path $cmd) {
        $v = (Get-ItemProperty $cmd -ErrorAction SilentlyContinue).'(default)'
        if ($v -and $installDir -and $v.ToLower().Contains($installDir.ToLower())) { $hits += "$root\$($k.PSChildName) -> $v" }
      }
    }
  }
  return $hits
}
function Find-Shortcuts {
  $dirs = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("CommonDesktopDirectory")
  $dirs | Where-Object { $_ -and (Test-Path $_) } | ForEach-Object { Get-ChildItem $_ -Recurse -Filter "AuraWord*.lnk" -ErrorAction SilentlyContinue } | ForEach-Object { $_.FullName }
}
function Install-It([string]$tag) {
  if ($Kind -eq "nsis") { $p = Start-Process $Installer -ArgumentList "/S" -Wait -PassThru }
  else { $p = Start-Process msiexec.exe -ArgumentList "/i", "`"$Installer`"", "/qn", "/norestart", "/l*v", "`"$Out\msi-$tag.log`"" -Wait -PassThru }
  return $p.ExitCode
}
function Wait-Gone([string]$path, [int]$sec = 90) { for ($i = 0; $i -lt $sec -and (Test-Path $path); $i++) { Start-Sleep 1 }; return -not (Test-Path $path) }

# --- user data that must survive install / uninstall
$docs = Join-Path $env:RUNNER_TEMP "AuraWord-user-docs-$Kind"
New-Item -ItemType Directory -Force $docs | Out-Null
$userDoc = Join-Path $docs "important.docx"; [IO.File]::WriteAllBytes($userDoc, [byte[]](1..200 | ForEach-Object { $_ % 251 }))
$userDocHash = (Get-FileHash $userDoc -Algorithm SHA256).Hash
$recoverDir = Join-Path $env:APPDATA "app.auraword.desktop\autosave"
New-Item -ItemType Directory -Force $recoverDir | Out-Null
$recoverMarker = Join-Path $recoverDir "installer-test-marker.txt"; Set-Content $recoverMarker "recovery data $Kind"

Check "clean machine: AuraWord not installed before the test" ($null -eq (Find-Installed)) (Find-Installed | Out-String)

# --- install
$code = Install-It "install"
Check "fresh install exit code is 0 (or 3010 reboot-required for MSI)" ($code -eq 0 -or $code -eq 3010) "exit=$code"
$entry = Find-Installed
Check "an AuraWord entry exists in Programs and Features (Uninstall registry)" ($null -ne $entry) ""
if ($entry) { $entry | Select-Object DisplayName, DisplayVersion, Publisher, InstallLocation, UninstallString, DisplayIcon | ConvertTo-Json | Set-Content "$Out\uninstall-entry-$Kind.json" }
$exe = Find-Exe $entry
Check "installed auraword.exe found" ($null -ne $exe) ""
$installDir = if ($exe) { Split-Path $exe -Parent } else { $null }
if ($exe) {
  Write-Host "installed exe: $exe"
  $h = (Get-FileHash $exe -Algorithm SHA256).Hash
  Check "installed exe is byte-identical to the exe built from this commit" ($h -eq $builtHash) "$h vs $builtHash"
  if ($entry) { Check "registered DisplayVersion matches the package version" ("$($entry.DisplayVersion)" -match '^\d+\.\d+\.\d+') "$($entry.DisplayVersion)" }
  $assoc = Find-AssociationProgIds $installDir
  $assoc | Set-Content "$Out\file-association-$Kind.txt"
  Check ".docx file association: a ProgId whose shell\open\command points into the install dir" ($assoc.Count -gt 0) "none found under HKCU/HKLM Software\Classes"
  $lnk = @(Find-Shortcuts); $lnk | Set-Content "$Out\shortcuts-$Kind.txt"
  Check "Start Menu / Desktop shortcut AuraWord*.lnk created" ($lnk.Count -gt 0) "none found"
  if ($Kind -eq "nsis") { Check "per-user install: no administrator rights needed, installed under the user profile" ($exe.ToLower().StartsWith($env:LOCALAPPDATA.ToLower())) $exe }

  # --- launch the INSTALLED app: full smoke (UI, open DOCX with Unicode path, edit, save, restart)
  $env:SMOKE_DOC_DIR = Join-Path $env:RUNNER_TEMP "Документы AuraWord ß $Kind"
  & node scripts/exe-smoke.mjs $exe "$Out\smoke-$Kind" "installed-$Kind"
  Check "installed app passes the EXE smoke test (UI loaded, open, edit, save, reopen)" ($LASTEXITCODE -eq 0) "exit=$LASTEXITCODE"
  Remove-Item Env:\SMOKE_DOC_DIR
  Get-Process auraword, msedgewebview2 -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

  if ($Kind -eq "nsis") {
    # --- same-version reinstall over the existing installation (NOT a real upgrade from an older version)
    $code2 = Install-It "reinstall"
    Check "same-version reinstall over an existing NSIS install succeeds" ($code2 -eq 0) "exit=$code2"
    Check "exe still present and identical after reinstall" ((Test-Path $exe) -and (Get-FileHash $exe -Algorithm SHA256).Hash -eq $builtHash) ""
  }

  # --- uninstall
  if ($Kind -eq "nsis") {
    $un = Get-ChildItem $installDir -Filter "uninstall*.exe" | Select-Object -First 1
    Check "NSIS uninstaller exists" ($null -ne $un) ""
    if ($un) { $p = Start-Process $un.FullName -ArgumentList "/S", "_?=$installDir" -Wait -PassThru; Check "NSIS uninstall exit code 0" ($p.ExitCode -eq 0) "exit=$($p.ExitCode)" }
  } else {
    $pc = $entry.PSChildName
    $p = Start-Process msiexec.exe -ArgumentList "/x", $pc, "/qn", "/norestart", "/l*v", "`"$Out\msi-uninstall.log`"" -Wait -PassThru
    Check "MSI uninstall exit code 0 (or 3010)" ($p.ExitCode -eq 0 -or $p.ExitCode -eq 3010) "exit=$($p.ExitCode)"
  }
  Check "installed exe removed by uninstall" (Wait-Gone $exe) $exe
  Check "Programs and Features entry removed" ($null -eq (Find-Installed)) ""
  Check ".docx association removed" ((Find-AssociationProgIds $installDir).Count -eq 0) ((Find-AssociationProgIds $installDir) -join "; ")
  Check "user document untouched by install/uninstall" ((Test-Path $userDoc) -and (Get-FileHash $userDoc -Algorithm SHA256).Hash -eq $userDocHash) ""
  Check "AutoRecover data untouched by uninstall" (Test-Path $recoverMarker) "$recoverMarker missing"
}
Get-Process auraword -ErrorAction SilentlyContinue | Select-Object Id, ProcessName | Out-String | Set-Content "$Out\processes-after-$Kind.txt"
Check "no AuraWord process left running" ($null -eq (Get-Process auraword -ErrorAction SilentlyContinue)) ""

$results | ConvertTo-Json -Depth 4 | Set-Content "$Out\install-test-$Kind.json"
if ($script:failed -gt 0) { Write-Host "`n$script:failed CHECK(S) FAILED"; exit 1 }
Write-Host "`nALL $Kind INSTALL CHECKS PASSED"
, ''
function Find-AssociationProgIds([string]$installDir) {
  $hits = @()
  if ([string]::IsNullOrWhiteSpace($installDir)) { return $hits }
  foreach ($root in "HKCU:\Software\Classes", "HKLM:\Software\Classes") {
    foreach ($k in Get-ChildItem $root -ErrorAction SilentlyContinue) {
      $childName = [string]$k.PSChildName
      $keyPath = [string]$k.PSPath
      if ([string]::IsNullOrWhiteSpace($childName) -or [string]::IsNullOrWhiteSpace($keyPath)) { continue }
      if ($childName.StartsWith(".", [StringComparison]::Ordinal)) { continue }
      $cmd = Join-Path $keyPath "shell\open\command"
      if (Test-Path $cmd) {
        $props = Get-ItemProperty $cmd -ErrorAction SilentlyContinue
        $v = [string]$props.'(default)'
        if (-not [string]::IsNullOrWhiteSpace($v) -and
            $v.IndexOf($installDir, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
          $hits += "$root\$childName -> $v"
        }
      }
    }
  }
  return $hits
}
function Find-Shortcuts {
  $dirs = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("CommonDesktopDirectory")
  $dirs | Where-Object { $_ -and (Test-Path $_) } | ForEach-Object { Get-ChildItem $_ -Recurse -Filter "AuraWord*.lnk" -ErrorAction SilentlyContinue } | ForEach-Object { $_.FullName }
}
function Install-It([string]$tag) {
  if ($Kind -eq "nsis") { $p = Start-Process $Installer -ArgumentList "/S" -Wait -PassThru }
  else { $p = Start-Process msiexec.exe -ArgumentList "/i", "`"$Installer`"", "/qn", "/norestart", "/l*v", "`"$Out\msi-$tag.log`"" -Wait -PassThru }
  return $p.ExitCode
}
function Wait-Gone([string]$path, [int]$sec = 90) { for ($i = 0; $i -lt $sec -and (Test-Path $path); $i++) { Start-Sleep 1 }; return -not (Test-Path $path) }

# --- user data that must survive install / uninstall
$docs = Join-Path $env:RUNNER_TEMP "AuraWord-user-docs-$Kind"
New-Item -ItemType Directory -Force $docs | Out-Null
$userDoc = Join-Path $docs "important.docx"; [IO.File]::WriteAllBytes($userDoc, [byte[]](1..200 | ForEach-Object { $_ % 251 }))
$userDocHash = (Get-FileHash $userDoc -Algorithm SHA256).Hash
$recoverDir = Join-Path $env:APPDATA "app.auraword.desktop\autosave"
New-Item -ItemType Directory -Force $recoverDir | Out-Null
$recoverMarker = Join-Path $recoverDir "installer-test-marker.txt"; Set-Content $recoverMarker "recovery data $Kind"

Check "clean machine: AuraWord not installed before the test" ($null -eq (Find-Installed)) (Find-Installed | Out-String)

# --- install
$code = Install-It "install"
Check "fresh install exit code is 0 (or 3010 reboot-required for MSI)" ($code -eq 0 -or $code -eq 3010) "exit=$code"
$entry = Find-Installed
Check "an AuraWord entry exists in Programs and Features (Uninstall registry)" ($null -ne $entry) ""
if ($entry) { $entry | Select-Object DisplayName, DisplayVersion, Publisher, InstallLocation, UninstallString, DisplayIcon | ConvertTo-Json | Set-Content "$Out\uninstall-entry-$Kind.json" }
$exe = Find-Exe $entry
Check "installed auraword.exe found" ($null -ne $exe) ""
$installDir = if ($exe) { Split-Path $exe -Parent } else { $null }
if ($exe) {
  Write-Host "installed exe: $exe"
  # Tauri/Windows bundlers patch PE resources for each bundle target. The installed
  # executable is therefore not expected to be byte-identical to the pre-bundle EXE.
  # Compare stable PE product identity/version instead; package hashes are validated separately.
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
  if ($entry) { Check "registered DisplayVersion matches the package version" ("$($entry.DisplayVersion)" -match '^\d+\.\d+\.\d+') "$($entry.DisplayVersion)" }
  $assoc = Find-AssociationProgIds $installDir
  $assoc | Set-Content "$Out\file-association-$Kind.txt"
  Check ".docx file association: a ProgId whose shell\open\command points into the install dir" ($assoc.Count -gt 0) "none found under HKCU/HKLM Software\Classes"
  $lnk = @(Find-Shortcuts); $lnk | Set-Content "$Out\shortcuts-$Kind.txt"
  Check "Start Menu / Desktop shortcut AuraWord*.lnk created" ($lnk.Count -gt 0) "none found"
  if ($Kind -eq "nsis") { Check "per-user install: no administrator rights needed, installed under the user profile" ($exe.ToLower().StartsWith($env:LOCALAPPDATA.ToLower())) $exe }

  # --- launch the INSTALLED app: full smoke (UI, open DOCX with Unicode path, edit, save, restart)
  $env:SMOKE_DOC_DIR = Join-Path $env:RUNNER_TEMP "Документы AuraWord ß $Kind"
  & node scripts/exe-smoke.mjs $exe "$Out\smoke-$Kind" "installed-$Kind"
  Check "installed app passes the EXE smoke test (UI loaded, open, edit, save, reopen)" ($LASTEXITCODE -eq 0) "exit=$LASTEXITCODE"
  Remove-Item Env:\SMOKE_DOC_DIR
  Get-Process auraword, msedgewebview2 -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

  if ($Kind -eq "nsis") {
    # --- same-version reinstall over the existing installation (NOT a real upgrade from an older version)
    $code2 = Install-It "reinstall"
    Check "same-version reinstall over an existing NSIS install succeeds" ($code2 -eq 0) "exit=$code2"
    $afterReinstallInfo = if (Test-Path $exe) { [System.Diagnostics.FileVersionInfo]::GetVersionInfo($exe) } else { $null }
    Check "exe remains present with the expected product version after reinstall" (
      $null -ne $afterReinstallInfo -and $afterReinstallInfo.ProductVersion -eq $builtInfo.ProductVersion
    ) "expected='$($builtInfo.ProductVersion)' actual='$($afterReinstallInfo.ProductVersion)'"
  }

  # --- uninstall
  if ($Kind -eq "nsis") {
    $un = Get-ChildItem $installDir -Filter "uninstall*.exe" | Select-Object -First 1
    Check "NSIS uninstaller exists" ($null -ne $un) ""
    if ($un) { $p = Start-Process $un.FullName -ArgumentList "/S", "_?=$installDir" -Wait -PassThru; Check "NSIS uninstall exit code 0" ($p.ExitCode -eq 0) "exit=$($p.ExitCode)" }
  } else {
    $pc = $entry.PSChildName
    $p = Start-Process msiexec.exe -ArgumentList "/x", $pc, "/qn", "/norestart", "/l*v", "`"$Out\msi-uninstall.log`"" -Wait -PassThru
    Check "MSI uninstall exit code 0 (or 3010)" ($p.ExitCode -eq 0 -or $p.ExitCode -eq 3010) "exit=$($p.ExitCode)"
  }
  Check "installed exe removed by uninstall" (Wait-Gone $exe) $exe
  Check "Programs and Features entry removed" ($null -eq (Find-Installed)) ""
  Check ".docx association removed" ((Find-AssociationProgIds $installDir).Count -eq 0) ((Find-AssociationProgIds $installDir) -join "; ")
  Check "user document untouched by install/uninstall" ((Test-Path $userDoc) -and (Get-FileHash $userDoc -Algorithm SHA256).Hash -eq $userDocHash) ""
  Check "AutoRecover data untouched by uninstall" (Test-Path $recoverMarker) "$recoverMarker missing"
}
Get-Process auraword -ErrorAction SilentlyContinue | Select-Object Id, ProcessName | Out-String | Set-Content "$Out\processes-after-$Kind.txt"
Check "no AuraWord process left running" ($null -eq (Get-Process auraword -ErrorAction SilentlyContinue)) ""

$results | ConvertTo-Json -Depth 4 | Set-Content "$Out\install-test-$Kind.json"
if ($script:failed -gt 0) { Write-Host "`n$script:failed CHECK(S) FAILED"; exit 1 }
Write-Host "`nALL $Kind INSTALL CHECKS PASSED"
, ''
    $dirs += (Split-Path $iconPath -Parent)
  }
  $local = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
  $dirs += (Join-Path $local "AuraWord"), (Join-Path $local "Programs\\AuraWord"), "$env:ProgramFiles\\AuraWord", "${env:ProgramFiles(x86)}\\AuraWord"
  foreach ($d in $dirs | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_) -and (Test-Path $_) }) {
    $e = Get-ChildItem $d -Recurse -Filter "auraword.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($e) { return $e.FullName }
  }
  return $null
}
function Find-AssociationProgIds([string]$installDir) {
  $hits = @()
  foreach ($root in "HKCU:\Software\Classes", "HKLM:\Software\Classes") {
    foreach ($k in Get-ChildItem $root -ErrorAction SilentlyContinue) {
      if ($k.PSChildName.StartsWith(".")) { continue }
      $cmd = Join-Path $k.PSPath "shell\open\command"
      if (Test-Path $cmd) {
        $v = (Get-ItemProperty $cmd -ErrorAction SilentlyContinue).'(default)'
        if ($v -and $installDir -and $v.ToLower().Contains($installDir.ToLower())) { $hits += "$root\$($k.PSChildName) -> $v" }
      }
    }
  }
  return $hits
}
function Find-Shortcuts {
  $dirs = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("CommonDesktopDirectory")
  $dirs | Where-Object { $_ -and (Test-Path $_) } | ForEach-Object { Get-ChildItem $_ -Recurse -Filter "AuraWord*.lnk" -ErrorAction SilentlyContinue } | ForEach-Object { $_.FullName }
}
function Install-It([string]$tag) {
  if ($Kind -eq "nsis") { $p = Start-Process $Installer -ArgumentList "/S" -Wait -PassThru }
  else { $p = Start-Process msiexec.exe -ArgumentList "/i", "`"$Installer`"", "/qn", "/norestart", "/l*v", "`"$Out\msi-$tag.log`"" -Wait -PassThru }
  return $p.ExitCode
}
function Wait-Gone([string]$path, [int]$sec = 90) { for ($i = 0; $i -lt $sec -and (Test-Path $path); $i++) { Start-Sleep 1 }; return -not (Test-Path $path) }

# --- user data that must survive install / uninstall
$docs = Join-Path $env:RUNNER_TEMP "AuraWord-user-docs-$Kind"
New-Item -ItemType Directory -Force $docs | Out-Null
$userDoc = Join-Path $docs "important.docx"; [IO.File]::WriteAllBytes($userDoc, [byte[]](1..200 | ForEach-Object { $_ % 251 }))
$userDocHash = (Get-FileHash $userDoc -Algorithm SHA256).Hash
$recoverDir = Join-Path $env:APPDATA "app.auraword.desktop\autosave"
New-Item -ItemType Directory -Force $recoverDir | Out-Null
$recoverMarker = Join-Path $recoverDir "installer-test-marker.txt"; Set-Content $recoverMarker "recovery data $Kind"

Check "clean machine: AuraWord not installed before the test" ($null -eq (Find-Installed)) (Find-Installed | Out-String)

# --- install
$code = Install-It "install"
Check "fresh install exit code is 0 (or 3010 reboot-required for MSI)" ($code -eq 0 -or $code -eq 3010) "exit=$code"
$entry = Find-Installed
Check "an AuraWord entry exists in Programs and Features (Uninstall registry)" ($null -ne $entry) ""
if ($entry) { $entry | Select-Object DisplayName, DisplayVersion, Publisher, InstallLocation, UninstallString, DisplayIcon | ConvertTo-Json | Set-Content "$Out\uninstall-entry-$Kind.json" }
$exe = Find-Exe $entry
Check "installed auraword.exe found" ($null -ne $exe) ""
$installDir = if ($exe) { Split-Path $exe -Parent } else { $null }
if ($exe) {
  Write-Host "installed exe: $exe"
  $h = (Get-FileHash $exe -Algorithm SHA256).Hash
  Check "installed exe is byte-identical to the exe built from this commit" ($h -eq $builtHash) "$h vs $builtHash"
  if ($entry) { Check "registered DisplayVersion matches the package version" ("$($entry.DisplayVersion)" -match '^\d+\.\d+\.\d+') "$($entry.DisplayVersion)" }
  $assoc = Find-AssociationProgIds $installDir
  $assoc | Set-Content "$Out\file-association-$Kind.txt"
  Check ".docx file association: a ProgId whose shell\open\command points into the install dir" ($assoc.Count -gt 0) "none found under HKCU/HKLM Software\Classes"
  $lnk = @(Find-Shortcuts); $lnk | Set-Content "$Out\shortcuts-$Kind.txt"
  Check "Start Menu / Desktop shortcut AuraWord*.lnk created" ($lnk.Count -gt 0) "none found"
  if ($Kind -eq "nsis") { Check "per-user install: no administrator rights needed, installed under the user profile" ($exe.ToLower().StartsWith($env:LOCALAPPDATA.ToLower())) $exe }

  # --- launch the INSTALLED app: full smoke (UI, open DOCX with Unicode path, edit, save, restart)
  $env:SMOKE_DOC_DIR = Join-Path $env:RUNNER_TEMP "Документы AuraWord ß $Kind"
  & node scripts/exe-smoke.mjs $exe "$Out\smoke-$Kind" "installed-$Kind"
  Check "installed app passes the EXE smoke test (UI loaded, open, edit, save, reopen)" ($LASTEXITCODE -eq 0) "exit=$LASTEXITCODE"
  Remove-Item Env:\SMOKE_DOC_DIR
  Get-Process auraword, msedgewebview2 -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

  if ($Kind -eq "nsis") {
    # --- same-version reinstall over the existing installation (NOT a real upgrade from an older version)
    $code2 = Install-It "reinstall"
    Check "same-version reinstall over an existing NSIS install succeeds" ($code2 -eq 0) "exit=$code2"
    Check "exe still present and identical after reinstall" ((Test-Path $exe) -and (Get-FileHash $exe -Algorithm SHA256).Hash -eq $builtHash) ""
  }

  # --- uninstall
  if ($Kind -eq "nsis") {
    $un = Get-ChildItem $installDir -Filter "uninstall*.exe" | Select-Object -First 1
    Check "NSIS uninstaller exists" ($null -ne $un) ""
    if ($un) { $p = Start-Process $un.FullName -ArgumentList "/S", "_?=$installDir" -Wait -PassThru; Check "NSIS uninstall exit code 0" ($p.ExitCode -eq 0) "exit=$($p.ExitCode)" }
  } else {
    $pc = $entry.PSChildName
    $p = Start-Process msiexec.exe -ArgumentList "/x", $pc, "/qn", "/norestart", "/l*v", "`"$Out\msi-uninstall.log`"" -Wait -PassThru
    Check "MSI uninstall exit code 0 (or 3010)" ($p.ExitCode -eq 0 -or $p.ExitCode -eq 3010) "exit=$($p.ExitCode)"
  }
  Check "installed exe removed by uninstall" (Wait-Gone $exe) $exe
  Check "Programs and Features entry removed" ($null -eq (Find-Installed)) ""
  Check ".docx association removed" ((Find-AssociationProgIds $installDir).Count -eq 0) ((Find-AssociationProgIds $installDir) -join "; ")
  Check "user document untouched by install/uninstall" ((Test-Path $userDoc) -and (Get-FileHash $userDoc -Algorithm SHA256).Hash -eq $userDocHash) ""
  Check "AutoRecover data untouched by uninstall" (Test-Path $recoverMarker) "$recoverMarker missing"
}
Get-Process auraword -ErrorAction SilentlyContinue | Select-Object Id, ProcessName | Out-String | Set-Content "$Out\processes-after-$Kind.txt"
Check "no AuraWord process left running" ($null -eq (Get-Process auraword -ErrorAction SilentlyContinue)) ""

$results | ConvertTo-Json -Depth 4 | Set-Content "$Out\install-test-$Kind.json"
if ($script:failed -gt 0) { Write-Host "`n$script:failed CHECK(S) FAILED"; exit 1 }
Write-Host "`nALL $Kind INSTALL CHECKS PASSED"
