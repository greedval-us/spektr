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

export function dockerDesktopExecutable({ ProgramFiles, ProgramW6432, SystemRoot }) {
  const programFiles = ProgramFiles || ProgramW6432 || (SystemRoot && win32.join(win32.dirname(SystemRoot), 'Program Files'));
  if (!programFiles || !win32.isAbsolute(programFiles)) return null;
  return win32.join(programFiles, 'Docker', 'Docker', 'resources', 'bin', 'docker.exe');
}

export function localProject(env) {
  const project = env.SPEKTR_COMPOSE_PROJECT || LOCAL_DOCKER.project;
  return /^[a-z0-9][a-z0-9_-]*$/.test(project) ? project : null;
}

function approvalContainer(inspected, { ip, port, healthPort }, trustedProject) {
  const match = inspected.trim().match(/^([a-f0-9]{64}) (\S+) (\S+) (.+)$/);
  if (!match) return null;
  const [, id, project, service, bindings] = match;
  if (project !== trustedProject || service !== LOCAL_DOCKER.service) return null;
  const ports = JSON.parse(bindings);
  const bound = (internal, external) => ports[internal + '/tcp']?.some(entry =>
    entry.HostIp === ip && Number(entry.HostPort) === external);
  return bound(DEFAULT_HEALTH_PORT, healthPort) && bound(DEFAULT_GRPC_PORT, port) ? id : null;
}

// Only the Windows user who already controls this local Docker daemon can grant access.
export async function approveLocalDevice(target, code, proof, signal) {
  if (process.platform !== 'win32' || !isLoopback(target.ip) || !APPROVAL_CODE_PATTERN.test(code)) return false;
  const docker = dockerDesktopExecutable(process.env);
  if (!docker || !existsSync(docker)) return false;
  const host = ['--host', LOCAL_DOCKER.host];
  const options = { signal, timeout: REQUEST_TIMEOUT.dockerMs, windowsHide: true, maxBuffer: LOCAL_DOCKER.maxOutputBytes };
  try {
    const { service, replica, approvalScript } = LOCAL_DOCKER;
    const project = localProject(process.env);
    if (!project) return false;
    const container = `${project}-${service}-${replica}`;
    const { stdout } = await run(docker, [...host, 'inspect', '--format', inspectFormat, container], options);
    const id = approvalContainer(stdout, target, project);
    if (!id) return false;
    const digest = createHash('sha256').update(proof, 'ascii').digest('hex');
    await run(docker, [...host, 'exec', id, 'node', approvalScript, code, digest], options);
    return true;
  } catch { return false; }
}
