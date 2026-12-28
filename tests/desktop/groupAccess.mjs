import assert from 'node:assert/strict';

export function accessFixture() {
  const commands = [];
  const lastCheckedAt = '2026-12-23T12:42:44Z';
  const group = {
    accountName: 'desktop', userId: '42', chatId: '-901', title: 'Обсуждение книг', username: 'books_test',
    status: 'replacement', reason: 'membership_missing', lastError: 'CHANNEL_PRIVATE', lastCheckedAt,
    firstFailedAt: '2026-12-22T11:11:11Z', nextCheckAt: '2026-12-24T15:00:00Z', failureCount: 2,
    archivedReplies: 7, pendingReplies: 1, historyCursor: '732', canCheck: true, canReassign: true,
    replacementAccount: 'reader', revision: '13:84',
    events: [{ occurredAt: lastCheckedAt, status: 'membership_missing', reason: 'membership_missing' }],
  };
  const archive = { accountName: 'desktop', userId: '42', chatId: '-902', title: 'Архив' + 'а'.repeat(80),
    status: 'restricted', reason: 'USER_BANNED_IN_CHANNEL', lastCheckedAt, revision: '4:0' };
  return {
    commands,
    list({ search, unavailableFilter }) {
      const groups = [group, archive].filter(row => (unavailableFilter === 'all' || row.status === unavailableFilter)
        && row.title.includes(search));
      return { accessRegistry: true, total: groups.length, unavailableGroups: groups };
    },
    control({ action, accountName, userId, revision }) {
      assert.deepEqual([accountName, userId, revision], ['desktop', '42', group.revision]);
      commands.push(action);
      if (action === 'access_check') Object.assign(group, { revision: '14:84', canCheck: false });
      if (action === 'reassign') Object.assign(group, { status: 'archived', reason: 'reassigned',
        revision: '15:0', canReassign: false, canCheck: false });
      return {};
    },
  };
}

export async function checkGroupAccess({ click, evaluate, settle, press, pressEscape, fill, resizeTo }, access) {
  await evaluate(() => document.querySelector('.monitor-tools [aria-haspopup]').focus());
  await press('Enter', 13);
  await settle(() => document.querySelectorAll('.access-row').length === 2);
  await evaluate(() => document.querySelector('.access-row summary').focus());
  await press('Enter', 13);
  await settle(() => document.querySelector('.access-row[open]'));
  const details = await evaluate(() => document.querySelector('.access-row[open]').innerText);
  assert.match(details, /Ручная проверка не раньше/);
  assert.match(details, /CHANNEL_PRIVATE/);
  assert.match(details, /ID 732/);
  assert.match(details, /Проверок в архиве\s+7/);
  assert.match(details, /Участие не подтверждено/);
  await press('Tab', 9);
  await press('Enter', 13);
  await settle(() => document.querySelector('.access-tools').parentElement.innerText.includes('Проверка доступа запрошена'));
  assert.deepEqual(access.commands, ['access_check']);
  await click('.access-row summary');
  await evaluate(() => document.querySelector('.access-actions [aria-haspopup]').focus());
  await press('Enter', 13);
  await settle(() => document.querySelector('.access-row dialog:modal')?.innerText.includes('reader'));
  pressEscape();
  await settle(() => document.activeElement.matches('.access-actions [aria-haspopup]'));
  assert.deepEqual(access.commands, ['access_check']);
  await press('Enter', 13);
  await settle(() => document.querySelector('.access-row dialog:modal'));
  await click('.access-row dialog:modal .action-primary');
  await settle(() => !document.querySelector('.access-actions button') && document.querySelector('.access-row').innerText.includes('В архиве'));
  assert.deepEqual(access.commands, ['access_check', 'reassign']);
  await evaluate(() => {
    const select = document.querySelector('.access-tools select');
    select.value = 'restricted';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle(() => document.querySelectorAll('.access-row').length === 1);
  await click('.access-row summary');
  await settle(() => document.querySelector('.access-row[open]')?.innerText.includes('Telegram ограничил участие'));
  assert.ok(await evaluate(() => {
    const pane = document.querySelector('.access-tools').parentElement;
    pane.lastElementChild.scrollIntoView({ block: 'end' });
    return !pane.querySelector('.access-actions button') && pane.scrollWidth <= pane.clientWidth &&
      pane.lastElementChild.getBoundingClientRect().bottom <= innerHeight;
  }), 'При крупном тексте все данные должны оставаться доступны в узком окне.');
  await fill('.access-tools input', 'Нет такой группы');
  await settle(() => document.querySelector('.access-summary')?.innerText.includes('Нет групп'));
  await resizeTo(1000, 460);
  await fill('.access-tools input', '');
  await settle(() => document.querySelectorAll('.access-row').length === 1);
  pressEscape();
  await settle(() => !document.querySelector('dialog[open]') && document.activeElement.matches('.monitor-tools [aria-haspopup]'));
  await resizeTo(360, 480);
}
