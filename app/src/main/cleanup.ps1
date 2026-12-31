# Reads (never writes) what the Cleanup tab needs from the registry and prints it as JSON.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$un = 'Microsoft\Windows\CurrentVersion\Uninstall\*'
$apps = @(Get-ItemProperty "HKLM:\SOFTWARE\$un", "HKLM:\SOFTWARE\WOW6432Node\$un", "HKCU:\Software\$un" | Where-Object { $_.DisplayName } | ForEach-Object {
  @{ name = "$($_.DisplayName)"; publisher = "$($_.Publisher)"; location = "$($_.InstallLocation)".Trim('"') } })
$games = @(Get-ChildItem 'HKCU:\Software\Valve\Steam\Apps' | ForEach-Object { @{ id = $_.PSChildName; name = "$($_.GetValue('Name'))" } })
$protocols = @(Get-ChildItem 'HKCU:\Software\Classes' | Where-Object { $_.Property -contains 'URL Protocol' } | ForEach-Object {
  $c = Get-Item -LiteralPath "$($_.PSPath)\shell\open\command"
  if ($c) { @{ key = $_.PSChildName; command = [Environment]::ExpandEnvironmentVariables("$($c.GetValue(''))") } } })
$rk = Get-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$run = @($rk.Property | Where-Object { $_ -and $_ -ne '(default)' } | ForEach-Object { @{ name = $_; command = [Environment]::ExpandEnvironmentVariables("$($rk.GetValue($_))") } })
$dead = @(Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | Where-Object { $_.GetValue('DisplayName') } | ForEach-Object {
  @{ key = $_.PSChildName; name = "$($_.GetValue('DisplayName'))"; command = "$($_.GetValue('UninstallString'))"; location = "$($_.GetValue('InstallLocation'))".Trim('"') } })
$paths = @(Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths' | ForEach-Object { @{ key = $_.PSChildName; command = "$($_.GetValue(''))" } })
$openwith = @(Get-ChildItem 'HKCU:\Software\Classes\Applications' | ForEach-Object {
  $c = Get-Item -LiteralPath "$($_.PSPath)\shell\open\command"
  if ($c) { @{ key = $_.PSChildName; command = "$($c.GetValue(''))" } } })
$software = @(Get-ChildItem 'HKCU:\Software' | Where-Object { @('Classes', 'Microsoft', 'Policies', 'WOW6432Node') -notcontains $_.PSChildName } | ForEach-Object {
  @{ name = $_.PSChildName; sub = @($_.GetSubKeyNames()) } })
$procs = @(Get-Process | ForEach-Object { $_.ProcessName } | Sort-Object -Unique)
@{ ok = $true; procs = $procs; dead = $dead; paths = $paths; openwith = $openwith; software = $software; steam = "$((Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath)"; apps = $apps; games = $games; protocols = $protocols; run = $run } | ConvertTo-Json -Depth 4 -Compress
