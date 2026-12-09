import assert from 'node:assert/strict';

export async function checkSessionDelete({ click, settle, evaluate, pressEscape, navigate }, deletions) {
  const action = '[data-session-delete="retired"]';
  await settle(() => document.querySelector('[data-session-delete="retired"]')?.checkVisibility());
  assert.equal(await evaluate(() => !!document.querySelector('[data-session-delete="desktop"]')), false);
  await click(action);
  await settle(() => document.querySelector('dialog[data-delete-session="retired"]')?.matches(':modal')
    && document.activeElement.matches('[data-delete-cancel]'));
  await pressEscape();
  await settle(() => !document.querySelector('dialog[open]') && !!document.querySelector('[data-session-row="retired"]'));
  assert.deepEqual(deletions, []);
  await click(action);
  await click('[data-delete-confirm]');
  await settle(() => !document.querySelector('[data-session-row="retired"]') && !document.querySelector('dialog[open]')
    && document.querySelector('[data-session-notice]')?.innerText.includes('retired'));
  assert.deepEqual(deletions, ['retired']);
  await navigate('Группы и каналы');
  await click('#groups-tab-queue');
  await settle(() => [...document.querySelectorAll('[data-target-id]')].some(row => row.innerText.includes('@handover_news')
    && row.innerText.includes('В очереди')));
  const privateRow = await evaluate(() => [...document.querySelectorAll('[data-target-id]')]
    .find(row => row.innerText.includes('Закрытый клуб'))?.innerText);
  assert.match(privateRow, /ссылк|приглашени/i);
  assert.match(privateRow, /-7979/);
  await click('[data-target-id] [data-add-invite]');
  await settle(() => document.querySelector('#groups-tab-import')?.ariaSelected === 'true'
    && document.activeElement.id === 'target-reference');
  await click('#groups-tab-queue');
  await navigate('Сессии Telegram');
}
