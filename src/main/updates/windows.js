import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Only acknowledge the launcher that started this instance, after the renderer loaded.
export function confirmPortableStartup() {
  const stage = process.env.SPEKTR_STAGE;
  const file = process.env.PORTABLE_EXECUTABLE_FILE;
  delete process.env.SPEKTR_STAGE;
  if (!stage || !file || !/^\.spektr-update-[\w-]{6}$/.test(stage)) return;
  try {
    writeFileSync(join(dirname(file), stage, 'started'), String(process.ppid), { flag: 'wx' });
  } catch { /* The installer retains the backup if confirmation is unavailable. */ }
}

// Keep the helper independent of the NSIS extraction directory, which disappears on exit.
const replacePortable = String.raw`
$ErrorActionPreference = 'Stop'
$old = $env:SPEKTR_OLD
$dir = [IO.Path]::GetDirectoryName($old)
$target = [IO.Path]::Combine($dir, 'Spektr.exe')
$stage = [IO.Path]::Combine($dir, $env:SPEKTR_STAGE)
$source = "$stage\Spektr.exe"
$backup = "$stage\previous.bak"
$started = "$stage\started"
$ready = "$stage\ready"
$installed = $false
$new = $null
function Get-Digest($path) {
  $stream = [IO.File]::OpenRead($path)
  $hash = [Security.Cryptography.SHA256]::Create()
  try { return [BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-', '') }
  finally { $stream.Dispose(); $hash.Dispose() }
}
function Start-Client($path) {
  $info = New-Object Diagnostics.ProcessStartInfo
  $info.UseShellExecute = $false
  $info.FileName = $path
  $info.WorkingDirectory = $dir
  $info.Arguments = '"--user-data-dir=' + $env:SPEKTR_PROFILE + '"'
  return [Diagnostics.Process]::Start($info)
}
try {
  if ($old -ine $target -and (Test-Path -LiteralPath $target)) { throw 'Spektr.exe already exists' }
  $app = Get-Process -Id $env:SPEKTR_PID
  $launcher = Get-Process -Id $env:SPEKTR_PARENT -ErrorAction SilentlyContinue
  $original = Get-Digest $old
  if ((Get-Digest $source) -ne $env:SPEKTR_HASH) { throw 'Checksum' }
  [IO.File]::WriteAllText($ready, 'ready')
  if (!$app.WaitForExit(120000)) { throw 'Application still running' }
  if ($launcher -and $launcher.Path -ieq $old -and !$launcher.WaitForExit(120000)) { throw 'Launcher still running' }
  for ($i=0; $i -lt 120; $i++) {
    try {
      $handle = [IO.File]::Open($old, 'Open', 'Read', 'None')
      $handle.Dispose()
      break
    } catch { Start-Sleep -Milliseconds 250 }
  }
  if ((Get-Digest $old) -ne $original -or (Get-Digest $source) -ne $env:SPEKTR_HASH) { throw 'Files changed' }
  if ($old -ieq $target) {
    [IO.File]::Replace($source, $target, $backup)
  } else {
    [IO.File]::Move($old, $backup)
    [IO.File]::Move($source, $target)
  }
  $installed = $true
  if ((Get-Digest $target) -ne $env:SPEKTR_HASH) { throw 'Invalid replacement' }
  $new = Start-Client $target
  $until = [DateTime]::UtcNow.AddSeconds(90)
  while (![IO.File]::Exists($started)) {
    if ($new.HasExited -or [DateTime]::UtcNow -ge $until) { throw 'Startup failed' }
    Start-Sleep -Milliseconds 200
  }
  if ([IO.File]::ReadAllText($started) -ne [string]$new.Id -or $new.WaitForExit(2000)) { throw 'Invalid startup' }
  if ((Get-Digest $backup) -ne $original -or (Get-Digest $target) -ne $env:SPEKTR_HASH) { throw 'Files changed' }
  [IO.File]::Delete($backup)
  [IO.File]::Delete($started)
  [IO.File]::Delete($ready)
  [IO.Directory]::Delete($stage)
} catch {
  $failure = $_.Exception.Message
  if ((!$new -or $new.HasExited) -and [IO.File]::Exists($backup) -and (Get-Digest $backup) -eq $original) {
    if ($installed -and (Get-Digest $target) -eq $env:SPEKTR_HASH) { [IO.File]::Move($target, $source) }
    [IO.File]::Move($backup, $old)
    $env:SPEKTR_STAGE = $null
    $null = Start-Client $old
  }
  if ([IO.Directory]::Exists($stage)) { [IO.File]::WriteAllText("$stage\error.txt", $failure) }
  if ([IO.File]::Exists($ready)) {
    Add-Type -AssemblyName System.Windows.Forms
    [void][System.Windows.Forms.MessageBox]::Show("Обновление не завершено. Подробности в $stage", 'Spektr')
  }
  exit 1
}
`;

/** @param {string} path @param {string | undefined} portable @param {string} sha256 @param {string} profile */
export async function installWindows(path, portable, sha256, profile) {
  if (!portable) {
    const setup = spawn(path, ['--updated'], { detached: true, stdio: 'ignore' });
    await once(setup, 'spawn');
    setup.unref();
    return;
  }
  const stage = dirname(path);
  if (dirname(stage) !== dirname(portable) || !/^\.spektr-update-[\w-]{6}$/.test(basename(stage)) ||
      basename(path) !== 'Spektr.exe') throw new Error('Invalid update path');
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^PORTABLE_/i.test(key)) delete env[key];
  Object.assign(env, { SPEKTR_OLD: portable, SPEKTR_STAGE: basename(stage), SPEKTR_PROFILE: profile,
    SPEKTR_PID: String(process.pid), SPEKTR_PARENT: String(process.ppid), SPEKTR_HASH: sha256 });
  const shell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  // Windows PowerShell can exit immediately under DETACHED_PROCESS. Give the
  // worker a separate hidden console via ShellExecute.
  const worker = Buffer.from(replacePortable, 'utf16le').toString('base64');
  const bootstrap = `
    $ErrorActionPreference = 'Stop'
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = [Diagnostics.Process]::GetCurrentProcess().MainModule.FileName
    $info.Arguments = '-NoProfile -NonInteractive -EncodedCommand ${worker}'
    $info.WorkingDirectory = [IO.Path]::GetDirectoryName($env:SPEKTR_OLD)
    $info.UseShellExecute = $true
    $info.WindowStyle = 'Hidden'
    [Diagnostics.Process]::Start($info).Dispose()
  `;
  const child = spawn(shell, ['-NoProfile', '-NonInteractive', '-Command', bootstrap],
    { cwd: dirname(portable), stdio: 'ignore', windowsHide: true, env });
  await once(child, 'spawn');
  child.unref();
  for (let i = 0; i < 300; i++) {
    if ((child.exitCode !== null && child.exitCode !== 0) || existsSync(join(stage, 'error.txt'))) throw new Error('Installer failed');
    if (existsSync(join(stage, 'ready'))) return;
    await delay(100);
  }
  if (child.exitCode === null) child.kill();
  throw new Error('Installer timeout');
}
