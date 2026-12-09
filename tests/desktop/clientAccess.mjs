import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';

const schema = fileURLToPath(new URL('../../proto/spektr/v1/client_access.proto', import.meta.url));
const { ClientAccess } = grpc.loadPackageDefinition(loader.loadSync(schema)).spektr.v1;
export const approvalCode = '4B7AE091';

export function addTestClientAccess(server, token, { approveOnPoll = false } = {}) {
  let device;
  let approved = false;
  let requests = 0;
  server.addService(ClientAccess.service, {
    requestAccess({ request }, done) {
      requests++;
      assert.ok(request.proof);
      if (device !== request.proof) {
        device = request.proof;
        approved = false;
        done(null, { approvalCode });
      } else {
        done(null, approved || approveOnPoll ? { token } : { approvalCode });
      }
    },
  });
  return {
    approve() {
      assert.ok(device, 'Сначала клиент должен запросить доступ.');
      approved = true;
    },
    requestCount: () => requests,
  };
}
