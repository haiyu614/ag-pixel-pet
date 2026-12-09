$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$srcFile = Join-Path $scriptDir 'WinSensor.cs'
$outExe = Join-Path $scriptDir 'WinSensor.exe'

$cscCandidates = @(
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe',
  'C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe'
)

$csc = $cscCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $csc) {
  throw 'Could not find .NET Framework 4.x csc.exe on this machine.'
}

Write-Host "Compiling WinSensor.cs with $csc ..."
& $csc /nologo /optimize+ /target:exe /out:$outExe /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll $srcFile
if ($LASTEXITCODE -ne 0) {
  throw "csc.exe failed with exit code $LASTEXITCODE"
}

Write-Host "Built $outExe successfully."
