import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';
import { promisify } from 'node:util';
import { DEFAULT_GRPC_PORT, DEFAULT_HEALTH_PORT } from '../../shared/config/network.js';
import { APPROVAL_CODE_PATTERN, LOCAL_DOCKER, REQUEST_TIMEOUT } from '../config/transport.js';
import { isLoopback } from './endpoint.js';

const run = promisify(execFile);
const inspectFormat = '{{.Id}} {{index .Config.Labels "com.docker.compose.project"}} {{index .Config.Labels "com.docker.compose.service"}} {{json .NetworkSettings.Ports}}';

/** @param {NodeJS.ProcessEnv} env */
export function dockerDesktopExecutable({ ProgramFiles, ProgramW6432, SystemRoot, SPEKTR_DOCKER_DESKTOP_DIR }) {
  // Auto-approval must never search PATH or use a network executable.
  if (SPEKTR_DOCKER_DESKTOP_DIR) {
    if (!/^[a-z]:[\\/]/i.test(SPEKTR_DOCKER_DESKTOP_DIR)) return null;
    return win32.join(SPEKTR_DOCKER_DESKTOP_DIR, 'resources', 'bin', 'docker.exe');
  }
  const programFiles = ProgramFiles || ProgramW6432 || (SystemRoot && win32.join(win32.dirname(SystemRoot), 'Program Files'));
  if (!programFiles || !win32.isAbsolute(programFiles)) return null;
  return win32.join(programFiles, 'Docker', 'Docker', 'resources', 'bin', 'docker.exe');
}

/** @param {NodeJS.ProcessEnv} env */
export function localProject(env) {
  const project = env.SPEKTR_COMPOSE_PROJECT || LOCAL_DOCKER.project;
  return /^[a-z0-9][a-z0-9_-]*$/.test(project) ? project : null;
}

/** @param {import('./ports.ts').ServerTarget} target @param {string | null} trustedProject @param {(...args: string[]) => Promise<string>} invoke */
export async function findApprovalContainer({ ip, port, healthPort }, trustedProject, invoke) {
  if (!trustedProject || !isLoopback(ip)) return null;
  const listed = await invoke('ps', '--no-trunc', '--quiet', '--filter', 'status=running',
    '--filter', 'label=com.docker.compose.project=' + trustedProject,
    '--filter', 'label=com.docker.compose.service=' + LOCAL_DOCKER.service);
  // Require one running candidate. Pin its full ID through inspection and exec.
  const candidate = listed.trim();
  if (!/^[a-f0-9]{64}$/.test(candidate)) return null;
  const inspected = await invoke('inspect', '--type', 'container', '--format', inspectFormat, candidate);
  const match = inspected.trim().match(/^([a-f0-9]{64}) (\S+) (\S+) (.+)$/);
  if (!match) return null;
  const [, id, project, service, bindings] = match;
  if (!bindings || id !== candidate || project !== trustedProject || service !== LOCAL_DOCKER.service) return null;
  /** @type {unknown} */
  const ports = JSON.parse(bindings);
  if (!ports || typeof ports !== 'object' || Array.isArray(ports)) return null;
  /** @param {number} internal @param {number} external */
  const bound = (internal, external) => {
    const entries = /** @type {Record<string, unknown>} */ (ports)[internal + '/tcp'];
    return Array.isArray(entries) && entries.some(/** @param {unknown} entry */ entry =>
      entry && typeof entry === 'object' && 'HostIp' in entry && 'HostPort' in entry &&
      entry.HostIp === ip && Number(entry.HostPort) === external);
  };
  return bound(DEFAULT_HEALTH_PORT, healthPort) && bound(DEFAULT_GRPC_PORT, port) ? id : null;
}

// Only the Windows user who already controls this local Docker daemon can grant access.
/** @param {import('./ports.ts').ServerTarget} target @param {string} code @param {string} proof @param {AbortSignal} signal */
export async function approveLocalDevice(target, code, proof, signal) {
  if (process.platform !== 'win32' || !isLoopback(target.ip) || !APPROVAL_CODE_PATTERN.test(code)) return false;
  const docker = dockerDesktopExecutable(process.env);
  if (!docker || !existsSync(docker)) return false;
  const host = ['--host', LOCAL_DOCKER.host];
  const options = { signal, timeout: REQUEST_TIMEOUT.dockerMs, windowsHide: true, maxBuffer: LOCAL_DOCKER.maxOutputBytes };
  try {
    /** @param {...string} args */
    const invoke = async (...args) => (await run(docker, [...host, ...args], options)).stdout;
    const id = await findApprovalContainer(target, localProject(process.env), invoke);
    if (!id) return false;
    const digest = createHash('sha256').update(proof, 'ascii').digest('hex');
    await invoke('exec', id, 'node', LOCAL_DOCKER.approvalScript, code, digest);
    return true;
  } catch { return false; }
}
