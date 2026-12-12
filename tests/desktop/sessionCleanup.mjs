import assert from 'node:assert/strict';
import grpc from '@grpc/grpc-js';

export function cleanupFixture(sessions) {
  let previews = 0;
  let starts = 0;
  let current;
  const accountName = 'desktop';
  return {
    handlers: {
      setParticipationChecked({ request }, done) {
        assert.equal(request.accountName, accountName);
        assert.equal(request.expectedUserId, '42');
        if (request.enabled && current?.status === 'running') {
          const metadata = new grpc.Metadata();
          metadata.set('spektr-participation-reason', 'cleanup_running');
          return done({ code: grpc.status.FAILED_PRECONDITION, metadata });
        }
        const session = sessions.find(row => row.accountName === accountName);
        session.acceptsJoins = request.enabled;
        done(null, session);
      },
      previewSessionCleanupChecked({ request }, done) {
        assert.deepEqual(request, { accountName, expectedUserId: '42' });
        done(null, { accountName, userId: request.expectedUserId, previewId: 'preview-' + ++previews,
          total: 5, groups: 2, channels: 1, privateChats: 2, owned: 1 });
      },
      cleanSession({ request }, done) {
        assert.deepEqual(request, { accountName, previewId: 'preview-' + previews });
        starts++;
        sessions.find(session => session.accountName === accountName).acceptsJoins = false;
        current = { accountName, jobId: request.previewId, status: 'running', total: 5, removed: 2, skipped: 0, failed: 0 };
        // Work started on the server before the client received its RPC reply.
        done({ code: grpc.status.DEADLINE_EXCEEDED, details: 'Response lost' });
      },
      getSessionCleanup({ request }, done) {
        assert.equal(request.accountName, accountName);
        assert.equal(request.expectedUserId, '42');
        if (request.jobId) assert.equal(request.jobId, current.jobId);
        done(null, current ?? { accountName, status: 'idle' });
      },
    },
    finish() {
      current = { ...current, status: 'partial', removed: 3, skipped: 1, failed: 1, verified: true,
        remainingDialogs: 2, unresolvedRequests: 1, reason: 'Один диалог недоступен.' };
    },
    starts: () => starts,
  };
}

export async function checkSessionCleanup({ click, settle, evaluate }, fixture) {
  const open = () => click('[data-session-cleanup="desktop"]');
  const typeName = value => evaluate(value => {
    const input = document.querySelector('#cleanup-confirm-name');
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  assert.equal(await evaluate(() => !!document.querySelector('[data-session-cleanup="unsynced"]')), false);
  await open();
  await settle(() => document.querySelector('dialog[open] #cleanup-confirm-name')?.checkVisibility());
  assert.equal(await evaluate(() => document.querySelector('[data-cleanup-confirm]').disabled), true);
  await typeName('archive');
  assert.equal(await evaluate(() => document.querySelector('[data-cleanup-confirm]').disabled), true);
  assert.match(await evaluate(() => document.querySelector('dialog').innerText), /будут пропущены \(1\)/);
  await evaluate(() => document.querySelector('dialog button[type="button"]').click());
  assert.equal(fixture.starts(), 0);

  await open();
  await settle(() => document.querySelector('#cleanup-confirm-name')?.checkVisibility());
  await typeName('desktop');
  await click('[data-cleanup-confirm]');
  await settle(() => document.querySelector('[data-cleanup-status="running"]')?.checkVisibility());
  assert.equal(fixture.starts(), 1);
  await click('[data-cleanup-close]');
  await settle(() => document.querySelector('[data-session-participation="desktop"]')?.checked === false);
  await click('[data-session-participation="desktop"]');
  await settle(() => /очистк/i.test(document.querySelector('main [role="alert"]')?.textContent || '')
    && document.querySelector('[data-session-participation="desktop"]').checked === false);
  await open();
  await settle(() => document.querySelector('[data-cleanup-status="running"]')?.checkVisibility());
  fixture.finish();
  await settle(() => document.querySelector('[data-cleanup-status="partial"]')?.innerText.includes('Один диалог недоступен.'));
  assert.match(await evaluate(() => document.querySelector('dialog').innerText), /Осталось диалогов в Telegram — 2/);
  await click('[data-cleanup-preview]');
  await settle(() => document.querySelector('#cleanup-confirm-name')?.value === '');
  assert.equal(await evaluate(() => document.querySelector('[data-cleanup-confirm]').disabled), true);
  await evaluate(() => document.querySelector('dialog button[type="button"]').click());
  assert.equal(fixture.starts(), 1);
  await click('[data-session-participation="desktop"]');
  await settle(() => document.querySelector('[data-session-participation="desktop"]')?.checked === true
    && !document.querySelector('main [role="alert"]'));
}
