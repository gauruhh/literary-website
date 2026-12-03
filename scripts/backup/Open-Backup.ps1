<#
.SYNOPSIS
  Decrypts a downloaded backup with your offline age key and verifies every checksum.
.DESCRIPTION
  Windows counterpart of scripts/backup/open.sh (docs/runbooks/backup-restore.md).
  Needs age.exe (https://age-encryption.org) and tar.exe (built into Windows 10 and 11).
  The output folder holds PLAINTEXT: keep it outside the project folder and outside synced
  folders, and delete it when the check or restore is finished.
.EXAMPLE
  .\scripts\backup\Open-Backup.ps1 -Backup D:\backups\db-backup-20261203T203000Z.tar.gz.age `
    -Identity E:\backup-key.txt -Output D:\restore\20261203
#>
param(
  [Parameter(Mandatory)] [string] $Backup,
  [Parameter(Mandatory)] [string] $Identity,
  [Parameter(Mandatory)] [string] $Output
)
$ErrorActionPreference = 'Stop'

$project = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$outFull = [System.IO.Path]::GetFullPath($Output)
if ($outFull.StartsWith($project, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Choose an output folder outside the project, so plaintext can never be committed."
}
if ((Test-Path $outFull) -and (Get-ChildItem $outFull -Force | Select-Object -First 1)) {
  throw "Output folder is not empty: $outFull"
}
New-Item -ItemType Directory -Force $outFull | Out-Null

$header = [System.Text.Encoding]::ASCII.GetString([System.IO.File]::ReadAllBytes($Backup)[0..20])
if ($header -ne 'age-encryption.org/v1') { throw "Not an age-encrypted backup: $Backup" }

$tarball = Join-Path $outFull 'backup.tar.gz'
& age -d -i $Identity -o $tarball $Backup
if ($LASTEXITCODE -ne 0) { throw "Decryption failed (wrong key or damaged file)." }
& tar -xzf $tarball -C $outFull
if ($LASTEXITCODE -ne 0) { throw "Unpacking failed." }
Remove-Item $tarball

$sums = Join-Path $outFull 'SHA256SUMS'
$listed = 0; $bad = 0
foreach ($line in Get-Content -LiteralPath $sums -Encoding utf8) {
  if (-not $line) { continue }
  $expected, $name = $line -split '\s+\*?', 2
  $listed++
  $path = Join-Path $outFull ($name -replace '^\./', '')
  if (-not (Test-Path -LiteralPath $path)) { Write-Host "MISSING  $name"; $bad++; continue }
  $actual = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($actual -ne $expected) { Write-Host "CHANGED  $name"; $bad++ }
}
$present = (Get-ChildItem $outFull -Recurse -File | Where-Object Name -ne 'SHA256SUMS').Count
if ($present -ne $listed) { Write-Host "File count differs: $listed listed, $present present"; $bad++ }
if ($bad -gt 0) { throw "Verification FAILED ($bad problem(s)). Do not rely on this backup." }
Write-Host "Verified: $listed files, every checksum matches. Plaintext is in $outFull (delete it when done)."
