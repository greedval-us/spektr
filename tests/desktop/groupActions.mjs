import assert from 'node:assert/strict';

export async function checkGroupActions({ click, settle, evaluate, resizeTo }, targets, deletions, retries) {
  await resizeTo(1000, 680);
  await settle(() => document.querySelectorAll('[data-target-id]').length === 6);
  assert.equal(await evaluate(() => document.querySelector('main').scrollHeight <= document.querySelector('main').clientHeight), true);
  await click('[data-queue-page="next"]');
  await settle(() => document.querySelector('[data-target-id="23"]') && !document.querySelector('[data-target-id="29"]'));
  await click('[data-queue-page="previous"]');
  await settle(() => !!document.querySelector('[data-target-id="29"]'));
  await resizeTo(360, 600);
  await settle(() => document.querySelectorAll('[data-target-id]').length === 3);
  const originals = targets.slice(0, 3).map(row => ({ ...row }));
  const link = 'https://t.me/+' + 'x'.repeat(120);
  for (const target of targets.slice(0, 3)) {
    Object.assign(target, { reference: link, status: 'joining', accountName: 'desktop', attemptCount: 3,
      failureReason: 'temporary', nextAttemptAt: '2026-12-15T12:10:00Z' });
  }
  await click('.queue-refresh');
  await settle(() => document.querySelectorAll('.target-row-info time').length === 3);
  const layout = await evaluate(() => {
    const main = document.querySelector('main');
    return { width: main.scrollWidth, clientWidth: main.clientWidth, height: main.scrollHeight, clientHeight: main.clientHeight,
      rows: [...document.querySelectorAll('.target-row')].map(row => row.getBoundingClientRect().height) };
  });
  assert.ok(layout.height <= layout.clientHeight && layout.width <= layout.clientWidth, JSON.stringify(layout));
  await click('[data-target-info="29"]');
  await settle(() => document.querySelector('[data-target-detail="29"]')?.matches(':modal'));
  const detail = await evaluate(() => document.querySelector('[data-target-detail="29"]').innerText);
  assert.ok(detail.includes(link));
  assert.match(detail, /Временный сбой/);
  assert.match(detail, /Следующая попытка/);
  await click('[data-target-detail="29"] button');
  Object.assign(targets[0], { status: 'awaiting_approval', failureReason: 'expired_invite',
    nextCheckAt: '2026-12-16T12:10:00Z', nextAttemptAt: '' });
  await click('.queue-refresh');
  await settle(() => document.querySelector('[data-target-id="29"] .target-row-info time')?.dateTime === '2026-12-16T12:10:00Z');
  assert.equal(await evaluate(() => !!document.querySelector('[data-target-retry="29"]')), false);
  await click('[data-target-info="29"]');
  const waiting = await evaluate(() => document.querySelector('[data-target-detail="29"]').innerText);
  assert.match(waiting, /Заявка отправлена/);
  assert.match(waiting, /Следующая проверка/);
  assert.match(waiting, /Срок приглашения истёк/);
  assert.doesNotMatch(waiting, /Следующая попытка/);
  await click('[data-target-detail="29"] button');
  for (const [index, original] of originals.entries()) {
    targets[index] = original;
  }
  const target = targets.find(row => row.id === '28');
  Object.assign(target, { status: 'failed', failureReason: 'invalid_link', attemptCount: 3 });
  await click('.queue-refresh');
  await settle(() => document.querySelector('[data-target-id="28"]')?.innerText.includes('Ссылка недействительна'));
  assert.match(await evaluate(() => document.querySelector('[data-target-id="28"]').innerText), /Попыток\s+—\s+3/);
  await click('[data-target-retry="28"]');
  await settle(() => document.querySelector('[data-target-id="28"]')?.innerText.includes('В очереди'));
  assert.deepEqual(retries, ['28']);
  await click('[data-target-delete="28"]');
  await settle(() => document.querySelector('[data-target-confirm]')?.matches(':modal') &&
    document.activeElement.matches('[data-target-confirm-cancel]'));
  await click('[data-target-confirm-cancel]');
  await settle(() => !document.querySelector('[data-target-confirm]'));
  assert.deepEqual(deletions, []);
  await click('[data-target-delete="28"]');
  await click('[data-target-confirm-submit]');
  await settle(() => !document.querySelector('[data-target-id="28"]') && !!document.querySelector('[data-target-id="26"]'));
  assert.deepEqual(deletions.map(request => request.id), ['28']);
  Object.assign(targets.find(row => row.id === '27'), { status: 'remove_failed', failureReason: 'restricted' });
  await click('.queue-refresh');
  await settle(() => document.querySelector('[data-target-id="27"]')?.innerText.includes('Telegram запретил выход'));
  await click('[data-target-delete="27"]');
  await settle(() => document.querySelector('[data-target-confirm]')?.innerText.includes('archive'));
  await click('[data-target-confirm-submit]');
  await settle(() => document.querySelector('[data-target-id="27"]')?.innerText.includes('Ожидает удаления')
    && !document.querySelector('[data-target-delete="27"]'));
  assert.deepEqual(deletions.map(request => request.id), ['28', '27']);
}
