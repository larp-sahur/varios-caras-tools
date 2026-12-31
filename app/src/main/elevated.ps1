# Runs with administrator rights after the user accepts the Windows prompt. $job is the list the app showed and the user picked,
# already checked against its hash. Every registry entry is exported before it is deleted.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName Microsoft.VisualBasic
function Present($p) { [IO.File]::Exists($p) -or [IO.Directory]::Exists($p) }
# Deletes without ever entering a link to another folder.
function Wipe($p) {
  $a = [IO.File]::GetAttributes($p); $dir = ($a -band [IO.FileAttributes]::Directory) -ne 0; $link = ($a -band [IO.FileAttributes]::ReparsePoint) -ne 0
  if ($dir) { if (-not $link) { foreach ($c in [IO.Directory]::GetFileSystemEntries($p)) { Wipe $c } }; [IO.Directory]::Delete($p, $false) }
  else { [IO.File]::SetAttributes($p, [IO.FileAttributes]::Normal); [IO.File]::Delete($p) }
}
function Reg { & "$env:SystemRoot\System32\reg.exe" @args 2>&1 | Out-Null; if ($LASTEXITCODE -ne 0) { throw "reg $($args[0])" } }
function Backup($key, $file) { Reg export $key $file /y; if (-not (Test-Path -LiteralPath $file) -or (Get-Item -LiteralPath $file).Length -eq 0) { throw 'backup' } }
$out = @(foreach ($i in $job.items) {
  $err = ''
  try {
    switch ($i.kind) {
      'path' {
        $full = [IO.Path]::GetFullPath($i.path); if ($full.Split('\').Length -lt 3 -or $full.StartsWith("$env:SystemRoot\", 'OrdinalIgnoreCase')) { throw 'protected' }
        if (Present $full) {
          if ($i.forever) { Wipe $full }
          elseif ([IO.Directory]::Exists($full)) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($full, 'OnlyErrorDialogs', 'SendToRecycleBin') }
          else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($full, 'OnlyErrorDialogs', 'SendToRecycleBin') }
          if (Present $full) { throw 'still there' }
        }
      }
      'key' { Backup $i.key $i.file; Reg delete $i.key /f }
      'value' { Backup $i.key $i.file; Reg delete $i.key /v $i.value /f }
      'service' {
        Backup $i.key $i.file; Stop-Service -Name $i.value -Force -ErrorAction SilentlyContinue
        & "$env:SystemRoot\System32\sc.exe" delete $i.value | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'sc' }
      }
      'task' {
        $at = $i.key.LastIndexOf('\') + 1; $tp = $i.key.Substring(0, $at); $tn = $i.key.Substring($at)
        $x = Export-ScheduledTask -TaskName $tn -TaskPath $tp; if (-not $x) { throw 'backup' }; [IO.File]::WriteAllText($i.file, $x, [Text.Encoding]::Unicode)
        Unregister-ScheduledTask -TaskName $tn -TaskPath $tp -Confirm:$false
      }
      default { throw 'kind' }
    }
  } catch { $err = "$($_.Exception.Message)"; if (-not $err) { $err = 'error' } }
  @{ id = $i.id; error = $err }
})
[IO.File]::WriteAllText($job.out, (ConvertTo-Json -InputObject $out -Depth 3 -Compress), (New-Object Text.UTF8Encoding $false))
