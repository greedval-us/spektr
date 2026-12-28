import assert from 'node:assert/strict';
import grpc from '@grpc/grpc-js';

export function journalFixture() {
  const now = Date.now();
  const future = new Date(now + 3600_000).toISOString();
  const past = new Date(now - 3600_000).toISOString();
  const occurredAt = new Date(now - 7200_000).toISOString();
  const rows = [
    { id: '104', operation: 'rpc', method: 'channels.JoinChannel', reason: 'FLOOD_WAIT', rpcCode: 420, retryAt: future,
      chatId: '-901', stage: 'membership' },
    { id: '103', operation: 'rpc', method: 'messages.GetHistory', reason: 'FROZEN_METHOD_INVALID', rpcCode: 420 },
    { id: '102', operation: 'login', reason: 'FLOOD_WAIT', retryAt: past },
    { id: '101', operation: 'updates', reason: 'TIMEOUT' },
    { id: '100', operation: 'connect', reason: 'SESSION_REVOKED', rpcCode: 401 },
  ].map(row => ({ ...row, occurredAt }));
  let attempt = 0;
  function list(call, done) {
    assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
    const { accountName, beforeId, limit } = call.request;
    assert.equal(limit, 25);
    if (accountName === 'archive' && attempt++ === 0) return done({ code: grpc.status.UNAVAILABLE });
    if (accountName === 'archive') return done(null, { entries: [] });
    assert.equal(accountName, 'desktop');
    if (!beforeId) return done(null, { entries: rows.slice(0, 4), nextBeforeId: '101' });
    assert.equal(beforeId, '101');
    done(null, { entries: rows.slice(4) });
  }
  return { list, occurredAt, future };
}

export async function checkSessionErrors({ click, evaluate, settle, resizeTo, pressEscape }, fixture) {
  const previousSize = await evaluate(() => [innerWidth, innerHeight]);
  await resizeTo(1000, 680);
  const open = name => click('[data-session-errors-open="' + name + '"]');
  await open('desktop');
  await settle(() => document.querySelector('dialog[data-session-errors="desktop"]')?.matches(':modal') &&
    document.activeElement.matches('[data-session-errors-close]') && document.querySelectorAll('[data-session-error-id]').length === 4);
  const view = await evaluate(() => {
    const first = document.querySelector('[data-session-error-id="104"]');
    return {
      content: first.innerText,
      dates: [...first.querySelectorAll('time')].map(t => t.dateTime),
      states: [...document.querySelectorAll('[data-session-error-retry]')].map(node => node.dataset.sessionErrorRetry),
    };
  });
  assert.match(view.content, /Вступление в группу или канал/);
  assert.match(view.content, /ID чата -901 · Проверка участия/);
  assert.match(view.content, /Telegram ограничил частоту запросов/);
  assert.match(view.content, /FLOOD_WAIT · 420/);
  assert.deepEqual(view.dates, [fixture.occurredAt, fixture.future]);
  assert.deepEqual(view.states, ['wait', 'action', 'elapsed', 'unknown']);
  await click('[data-session-errors-more]');
  await settle(() => document.activeElement.dataset.sessionErrorId === '100' && !document.querySelector('[data-session-errors-more]'));
  assert.equal(await evaluate(() => document.querySelectorAll('[data-session-error-id]').length), 5);
  await click('[data-session-errors-refresh]');
  await settle(() => document.querySelectorAll('[data-session-error-id]').length === 4 && document.querySelector('[data-session-errors-more]'));
  await resizeTo(360, 300);
  const fits = await evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    const body = dialog.querySelector('.journal-body');
    const button = dialog.querySelector('[data-session-errors-close]');
    const rect = button.getBoundingClientRect();
    return dialog.getBoundingClientRect().right <= innerWidth && body.scrollWidth <= body.clientWidth &&
      body.clientHeight > 0 && body.scrollHeight > body.clientHeight &&
      button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  });
  assert.ok(fits, 'В узком окне журнал прокручивается вертикально, кнопка закрытия доступна.');
  pressEscape();
  await settle(() => !document.querySelector('dialog[open]') && document.activeElement.dataset.sessionErrorsOpen === 'desktop');
  await open('archive');
  await settle(() => document.querySelector('dialog[data-session-errors="archive"] [role="alert"]'));
  assert.equal(await evaluate(() => document.querySelectorAll('[data-session-error-id]').length), 0);
  await click('[data-session-errors-refresh]');
  await settle(() => document.querySelector('dialog [role="status"]')?.innerText.includes('пока нет записей'));
  await click('[data-session-errors-close]');
  await settle(() => document.activeElement.dataset.sessionErrorsOpen === 'archive');
  await resizeTo(...previousSize);
}
