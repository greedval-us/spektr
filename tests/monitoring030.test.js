import assert from 'node:assert/strict';
import test from 'node:test';
import { TelegramSessions } from '../src/main/grpc/protocol.js';
import { assignmentReason } from '../src/renderer/features/sessions/assignmentReason.ts';

const decode = (method, response) => {
  const rpc = Object.values(TelegramSessions.service).find(m=>m.originalName===method);
  return rpc.responseDeserialize(rpc.responseSerialize(response));
};

test('029 counters remain absent while a measured zero from 030 is retained',()=>{
  const usage = value => decode('listSessions',{sessions:[{rpcActivity:{usage:value}}]}).sessions[0].rpcActivity.usage;
  assert.equal(usage({live:15}).recovery,undefined);
  const current=usage({live:1,messages:0,recovery:3,maintenance:4});
  assert.deepEqual([current.messages,current.recovery,current.maintenance],[0,3,4]);
});

test('source holds, epoch milliseconds and deferred dispositions survive the desktop wire format',()=>{
  const [source,legacy]=decode('listMonitoring',{sources:[{collectionState:'boundary_unresolved',
    discussion:{boundaryReason:'not_before',retryAt:1800000000000,freshLagSeconds:0}},{state:'current'}]}).sources;
  assert.equal(source.collectionState,'boundary_unresolved');
  assert.equal(source.discussion.boundaryReason,'not_before');
  assert.equal(source.discussion.retryAt,'1800000000000');
  assert.equal(source.discussion.freshLagSeconds,0);
  assert.equal(legacy.collectionState,undefined);
  assert.equal(decode('listDeferredReplies',{items:[{disposition:'blocked'}]}).items[0].disposition,'blocked');
});

test('new assignment holds have distinct descriptions',()=>{
  assert.match(assignmentReason('capacity'),/нагрузк/);
  assert.match(assignmentReason('warming'),/обход/);
});

test('an unknown reason or invalid time cannot look like a confirmed history boundary',async()=>{
  const {boundaryInfo,collectionStatus,dispositionLabel}=await import('../src/renderer/features/monitoring/collectionStatus.ts');
  assert.equal(boundaryInfo(undefined),undefined);
  assert.equal(boundaryInfo(null),undefined);
  assert.equal(boundaryInfo({boundaryReason:'stale_page',retryAt:'invalid'}).time,undefined);
  assert.doesNotMatch(boundaryInfo({boundaryReason:'secret',retryAt:'0'}).reason,/secret/);
  assert.ok(boundaryInfo({boundaryReason:'empty',retryAt:'1800000000000'}).time);
  assert.equal(collectionStatus('unknown'),undefined);
  assert.match(collectionStatus('review'),/проверки/);
  assert.equal(dispositionLabel(undefined),undefined);
  assert.match(dispositionLabel('blocked'),/доступ/);
});
