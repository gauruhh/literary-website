<#
.SYNOPSIS
  Option B: re-seals a downloaded backup from your real key to a one-time key, without
  writing any plaintext to disk.
.DESCRIPTION
  docs/plans/option-b-restore-rehearsal.md. Decrypts the backup with your real identity and
  streams the result straight into a second age process that encrypts it to the one-time
  recipient. Plaintext passes only through memory between the two processes. The archive
  inside is unchanged, so the runner still verifies every file's SHA-256 when it opens it.
  Your real key never leaves this computer. Only the one-time identity goes to the rehearsal,
  and it is deleted the same day.
  Needs age.exe (1.3 or later, for post-quantum keys). age asks for your passphrase itself:
  type it only at age's prompt.
.EXAMPLE
  .\scripts\backup\Reseal-Backup.ps1 -Backup D:\backups\db-backup-20261213T051530Z.tar.gz.age `
    -Identity E:\backup-key.txt -Recipient age1pq1... -OutputFolder D:\rehearsal
#>
param(
  [Parameter(Mandatory)] [string] $Backup,
  [Parameter(Mandatory)] [string] $Identity,
  [Parameter(Mandatory)] [string] $Recipient,
  [Parameter(Mandatory)] [string] $OutputFolder
)
$ErrorActionPreference = 'Stop'

$name = Split-Path -Leaf $Backup
if ($name -notmatch '^(db|media)-backup-[0-9]{8}T[0-9]{6}Z\.tar\.gz\.age$') {
  throw "Expected a downloaded backup named db-backup-<time>.tar.gz.age or media-backup-<time>.tar.gz.age."
}
if ($Recipient -notmatch '^age1pq1[0-9a-z]+$') {
  throw "The recipient must be the one-time post-quantum PUBLIC key (age1pq1...), never a secret key."
}
$project = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($PSScriptRoot, '..', '..'))
$outDir = [System.IO.Path]::GetFullPath($OutputFolder)
if ($outDir.StartsWith($project, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Choose an output folder outside the project, so nothing can be committed by mistake."
}
New-Item -ItemType Directory -Force $outDir | Out-Null
$target = Join-Path $outDir $name
if (Test-Path -LiteralPath $target) { throw "The output file already exists: $target" }

function Read-AgeHeader([string] $Path) {
  $stream = [System.IO.File]::OpenRead($Path)
  try { $buffer = New-Object byte[] 21; $n = $stream.Read($buffer, 0, 21) } finally { $stream.Dispose() }
  return [System.Text.Encoding]::ASCII.GetString($buffer, 0, $n)
}
if ((Read-AgeHeader $Backup) -ne 'age-encryption.org/v1') { throw "Not an age-encrypted backup: $Backup" }

$age = (Get-Command age -CommandType Application | Select-Object -First 1).Source
function Start-Age([string[]] $Arguments, [bool] $RedirectIn, [bool] $RedirectOut) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $age
  $psi.Arguments = ($Arguments | ForEach-Object { '"' + $_ + '"' }) -join ' '
  $psi.UseShellExecute = $false
  $psi.RedirectStandardInput = $RedirectIn
  $psi.RedirectStandardOutput = $RedirectOut
  return [System.Diagnostics.Process]::Start($psi)
}

# Decrypt to standard output (age prompts for the passphrase on the console), encrypt from
# standard input: binary-safe .NET streams, no file, no PowerShell text pipeline.
$encrypt = Start-Age @('-r', $Recipient, '-o', $target) $true $false
$decrypt = Start-Age @('-d', '-i', $Identity, $Backup) $false $true
try {
  $decrypt.StandardOutput.BaseStream.CopyTo($encrypt.StandardInput.BaseStream)
} finally {
  $encrypt.StandardInput.Close()
  $decrypt.WaitForExit()
  $encrypt.WaitForExit()
}
if ($decrypt.ExitCode -ne 0 -or $encrypt.ExitCode -ne 0) {
  if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target }
  throw "Re-sealing failed (wrong key or passphrase, or a damaged file). Nothing was kept."
}
if ((Read-AgeHeader $target) -ne 'age-encryption.org/v1') {
  Remove-Item -LiteralPath $target
  throw "The output is not age-encrypted. Nothing was kept."
}
$hash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Host "Re-sealed $name to the one-time key: $((Get-Item -LiteralPath $target).Length) bytes, sha256 $hash"
Write-Host "Upload $target to the rehearsal inbox. No plaintext was written."
