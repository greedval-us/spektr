import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isIP } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { DEFAULT_GRPC_PORT, DEFAULT_HEALTH_PORT } from '../../shared/config/network.js';
import { APPROVAL_CODE_PATTERN, LOCAL_DOCKER, REQUEST_TIMEOUT } from '../config/transport.js';
import { connectionMessages } from '../resources/connection.js';
import { isLoopback } from './endpoint.js';
import { createGrpcClient } from './grpcClient.js';

const proto = fileURLToPath(new URL('../../../proto/spektr/v1/client_access.proto', import.meta.url));
const run = promisify(execFile);
let service;

export async function requestDeviceAccess({ ip, port, tls }, proof, signal) {
  if (!isIP(ip) || (!tls && !isLoopback(ip))) throw new Error(connectionMessages.tlsRequired);
  service ??= grpc.loadPackageDefinition(loader.loadSync(proto, { defaults: true })).spektr.v1.ClientAccess;
  const client = createGrpcClient(service, { ip, port, tls });
  let call;
  const abort = () => call?.cancel();
  try {
    signal.throwIfAborted();
    return await new Promise((resolve, reject) => {
      call = client.requestAccess({ proof }, { deadline: Date.now() + REQUEST_TIMEOUT.enrollmentMs },
        (error, reply) => error ? reject(error) : resolve(reply));
      signal.addEventListener('abort', abort, { once: true });
    });
  } finally {
    signal.removeEventListener('abort', abort);
    client.close();
  }
}

// Only the Windows user who already controls this local Docker daemon can grant access.
export async function approveLocalDevice({ ip, port, healthPort }, code, proof, signal) {
  if (process.platform !== 'win32' || !isLoopback(ip) || !APPROVAL_CODE_PATTERN.test(code)) return false;
  const docker = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Docker', 'Docker', 'resources', 'bin', 'docker.exe');
  if (!existsSync(docker)) return false;
  const host = ['--host', LOCAL_DOCKER.host];
  const options = { signal, timeout: REQUEST_TIMEOUT.dockerMs, windowsHide: true, maxBuffer: LOCAL_DOCKER.maxOutputBytes };
  try {
    const container = `${LOCAL_DOCKER.project}-${LOCAL_DOCKER.service}-1`;
    const { stdout } = await run(docker, [...host, 'inspect', '--format',
      '{{.Id}} {{index .Config.Labels "com.docker.compose.project"}} {{index .Config.Labels "com.docker.compose.service"}} {{json .NetworkSettings.Ports}}', container], options);
    const match = stdout.trim().match(/^([a-f0-9]{64}) (\S+) (\S+) (.+)$/);
    if (!match) return false;
    const [, id, project, serviceName, bindings] = match;
    if (project !== LOCAL_DOCKER.project || serviceName !== LOCAL_DOCKER.service) return false;
    const ports = JSON.parse(bindings);
    const bound = (key, value) => ports[key]?.some(entry => entry.HostIp === ip && Number(entry.HostPort) === value);
    if (!bound(`${DEFAULT_HEALTH_PORT}/tcp`, healthPort) || !bound(`${DEFAULT_GRPC_PORT}/tcp`, port)) return false;
    const digest = createHash('sha256').update(proof, 'ascii').digest('hex');
    await run(docker, [...host, 'exec', id, 'node', 'src/cli/approve-client.js', code, digest], options);
    return true;
  } catch { return false; }
}
