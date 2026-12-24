import assert from 'node:assert/strict';
import test from 'node:test';
import { TelegramSessions } from '../src/main/grpc/protocol.js';

const decode = (method, response) => {
  const rpc = Object.values(TelegramSessions.service).find(m=>m.originalName===method);
  return rpc.responseDeserialize(rpc.responseSerialize(response));
};

test('031 separates capture, RPC and write timing and keeps missing measurements absent',()=>{
  const sample={count:2,p50Ms:0,p90Ms:300,p95Ms:300,maximumMs:300,sampledAt:'2026-01-01T00:00:00Z'};
  const page=decode('listMonitoring',{performance:{comments:sample,reviews:15},
    sources:[{historyBoundary:{boundaryReason:'empty_page',retryAt:1800000000000}}],
    writes:{captures:{waiting:sample}}});
  assert.equal(page.performance.comments.p50Ms,0);
  assert.equal(page.performance.messages,null);
  assert.equal(page.performance.reviews,15);
  assert.equal(page.sources[0].historyBoundary.retryAt,'1800000000000');
  assert.equal(page.writes.captures.waiting.p95Ms,300);
  const [session]=decode('listSessions',{sessions:[{requestWait:sample,nextAssignmentSeconds:340,
    rpcActivity:{usage:{fresh:5,join:1}}}]}).sessions;
  assert.equal(session.requestWait.count,2);
  assert.equal(session.nextAssignmentSeconds,340);
  assert.equal(session.rpcActivity.usage.fresh,5);
  assert.equal(session.rpcActivity.usage.join,1);
  assert.equal(decode('listMonitoring',{}).performance,null);
});
