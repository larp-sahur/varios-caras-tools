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
@{ ok = $true; steam = "$((Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath)"; apps = $apps; games = $games; protocols = $protocols; run = $run } | ConvertTo-Json -Depth 4 -Compress
