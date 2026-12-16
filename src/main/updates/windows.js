import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

// The portable launcher holds its own EXE until Electron exits. Keep paths out of shell code.
const replacePortable = `
$ErrorActionPreference = 'Stop'
$target = $env:SPEKTR_TARGET
$source = $env:SPEKTR_SOURCE
$backup = $source + '.bak'
Wait-Process -Id $env:SPEKTR_PID -ErrorAction SilentlyContinue
try {
  if ((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $env:SPEKTR_HASH) { throw 'Checksum' }
  for ($i = 0; $i -lt 120; $i++) {
    try { [IO.File]::Replace($source, $target, $backup); break }
    catch [IO.IOException] { Start-Sleep -Milliseconds 500 }
  }
  if ([IO.File]::Exists($source)) { throw 'Locked' }
  try { Start-Process -FilePath $target }
  catch { [IO.File]::Replace($backup, $target, $source); throw }
  [IO.File]::Delete($backup)
} catch {
  Add-Type -AssemblyName System.Windows.Forms
  [void][System.Windows.Forms.MessageBox]::Show('Не удалось обновить Spektr. Проверьте доступ к папке программы.', 'Spektr')
} finally {
  [IO.File]::Delete($source)
}
`;

/** @param {string} path @param {string | undefined} portable @param {string} sha256 */
export async function installWindows(path, portable, sha256) {
  const executable = portable
    ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    : path;
  const args = portable ? ['-NoProfile', '-NonInteractive', '-Command', replacePortable] : ['--updated'];
  const env = { ...process.env };
  if (portable) {
    for (const key of Object.keys(env)) if (key.startsWith('PORTABLE_EXECUTABLE_')) delete env[key];
    Object.assign(env, { SPEKTR_TARGET: portable, SPEKTR_SOURCE: path, SPEKTR_PID: String(process.pid), SPEKTR_HASH: sha256 });
  }
  const child = spawn(executable, args, { detached: true, stdio: 'ignore', windowsHide: !!portable, env });
  await once(child, 'spawn');
  child.unref();
}
