# Reads (never writes) what the Uninstall tab needs and prints it as JSON.
# VC_ROOTS empty: the installed programs. Otherwise: everything that points inside those folders or to those files (separated by |).
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$un = 'Microsoft\Windows\CurrentVersion\Uninstall'
$apps = @(foreach ($p in @("HKLM\SOFTWARE\$un", "HKLM\SOFTWARE\WOW6432Node\$un", "HKCU\Software\$un")) {
  Get-ChildItem ("Registry::" + $p.Replace('HKLM', 'HKEY_LOCAL_MACHINE').Replace('HKCU', 'HKEY_CURRENT_USER')) | Where-Object { $_.GetValue('DisplayName') } | ForEach-Object {
    @{ key = "$p\$($_.PSChildName)"; name = "$($_.GetValue('DisplayName'))"; publisher = "$($_.GetValue('Publisher'))"; version = "$($_.GetValue('DisplayVersion'))"
      location = "$($_.GetValue('InstallLocation'))".Trim('"', ' '); icon = "$($_.GetValue('DisplayIcon'))"; command = "$($_.GetValue('UninstallString'))"; date = "$($_.GetValue('InstallDate'))"
      size = [double]"0$($_.GetValue('EstimatedSize') -as [int64])"; hidden = [bool](($_.GetValue('SystemComponent') -eq 1) -or $_.GetValue('ParentKeyName') -or $_.GetValue('ReleaseType')) } } })
if (-not $env:VC_ROOTS) { @{ ok = $true; apps = $apps } | ConvertTo-Json -Depth 4 -Compress; exit }

$roots = @($env:VC_ROOTS.Split('|') | Where-Object { $_ } | ForEach-Object { $_.ToLowerInvariant() })
function Hit($s) { if (-not $s) { return $false }; $t = [Environment]::ExpandEnvironmentVariables("$s").ToLowerInvariant(); foreach ($r in $roots) { if ($t.IndexOf($r) -ge 0) { return $true } }; return $false }
$refs = New-Object System.Collections.ArrayList
function Add($kind, $why, $key, $name, $target) { [void]$refs.Add(@{ kind = $kind; why = $why; key = $key; name = "$name"; target = "$target" }) }
function Hive($h) { if ($h -eq 'HKLM') { [Microsoft.Win32.Registry]::LocalMachine } else { [Microsoft.Win32.Registry]::CurrentUser } }
# keys whose command, under one of these subkeys, is in the program's folder
function Keys($h, $path, $subs, $why) {
  $k = (Hive $h).OpenSubKey($path); if (-not $k) { return }
  foreach ($n in $k.GetSubKeyNames()) { foreach ($s in $subs) {
    $c = if ($s) { $k.OpenSubKey("$n\$s") } else { $k.OpenSubKey($n) }; if (-not $c) { continue }
    $v = $c.GetValue(''); $c.Close(); if (Hit $v) { Add 'key' $why "$h\$path\$n" $n $v; break } } }
  $k.Close()
}
# values: the name or the data points to the program's folder
function Values($h, $path, $why, $byName) {
  $k = (Hive $h).OpenSubKey($path); if (-not $k) { return }
  foreach ($n in $k.GetValueNames()) { $v = $k.GetValue($n); $x = if ($byName) { $n } else { $v }; if ($n -and (Hit $x)) { Add 'value' $why "$h\$path" $n $x } }
  $k.Close()
}
foreach ($h in 'HKCU', 'HKLM') {
  foreach ($w in @('Software', 'Software\WOW6432Node')) {
    Values $h "$w\Microsoft\Windows\CurrentVersion\Run" 'startup' $false
    Values $h "$w\Microsoft\Windows\CurrentVersion\RunOnce" 'startup' $false
    Keys $h "$w\Microsoft\Windows\CurrentVersion\App Paths" @('') 'apppath'
  }
  $c = 'Software\Classes'
  Keys $h $c @('shell\open\command') 'class'
  Keys $h "$c\Applications" @('shell\open\command') 'openwith'
  foreach ($b in '*', 'Directory', 'Directory\Background', 'Folder', 'Drive') { Keys $h "$c\$b\shell" @('command') 'menu' }
  foreach ($b in "$c\CLSID", "$c\WOW6432Node\CLSID") { Keys $h $b @('InprocServer32', 'LocalServer32') 'com' }
  Values $h 'Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers' 'trace' $true
}
Values 'HKCU' 'Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Compatibility Assistant\Store' 'trace' $true
Values 'HKCU' 'Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache' 'trace' $true
Values 'HKLM' 'SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy\FirewallRules' 'firewall' $false
$sv = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey('SYSTEM\CurrentControlSet\Services')
foreach ($n in $sv.GetSubKeyNames()) { $k = $sv.OpenSubKey($n); if ($k) { $v = $k.GetValue('ImagePath'); $k.Close(); if (Hit $v) { Add 'service' 'service' "HKLM\SYSTEM\CurrentControlSet\Services\$n" $n $v } } }
foreach ($t in Get-ScheduledTask) { foreach ($a in $t.Actions) { if ($a.Execute -and (Hit ("$($a.Execute)".Trim('"')))) { Add 'task' 'task' "$($t.TaskPath)$($t.TaskName)" $t.TaskName $a.Execute; break } } }

$software = @(foreach ($p in 'HKCU\Software', 'HKLM\SOFTWARE', 'HKLM\SOFTWARE\WOW6432Node') {
  $k = (Hive $p.Substring(0, 4)).OpenSubKey($p.Substring(5)); if (-not $k) { continue }
  foreach ($n in $k.GetSubKeyNames()) { if (@('Classes', 'Policies', 'WOW6432Node') -contains $n) { continue }; $s = $k.OpenSubKey($n); if ($s) { @{ root = $p; name = $n; sub = @($s.GetSubKeyNames()) }; $s.Close() } }
  $k.Close() })
@{ ok = $true; apps = $apps; refs = @($refs); software = $software } | ConvertTo-Json -Depth 4 -Compress
