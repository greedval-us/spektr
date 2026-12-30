import assert from 'node:assert/strict';

async function checkCaptureControls({ click, settle, evaluate, waitForId, readIds }) {
  const input = (selector, value) => evaluate(([selector, value]) => {
    const field = document.querySelector(selector);
    field.value = value;
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  }, [selector, value]);
  await input('[data-chat-search]', 'подключения 25');
  await waitForId('-1026');
  assert.deepEqual(await readIds(), ['-1026']);
  await input('[data-chat-search]', '');
  await waitForId('-1001');
  await click('[data-select-chats]');
  await click('[data-membership-open="-1001"]');
  await click('[data-session-page="next"]');
  await waitForId('-1007');
  await click('[data-membership-open="-1007"]');
  await click('[data-configure-selected]');
  await settle(() => !!document.querySelector('[data-scenario-new]'));
  await click('[data-scenario-new]');
  await input('[data-scenario-name]', 'Черновик');
  await input('[data-scenario-collection]', '12');
  await input('[data-scenario-priority]', '4');
  await click('[data-scenario-save]');
  await settle(() => document.querySelector('[data-capture-scenario]')?.value === '3');
  await click('[data-scenario-edit]');
  await input('[data-scenario-name]', 'Подборка');
  await click('[data-scenario-save]');
  await settle(() => !!document.querySelector('[data-scenario-reload]'));
  assert.equal(await evaluate(() => document.querySelector('[data-scenario-name]').value), 'Подборка');
  await click('[data-scenario-reload]');
  await settle(() => document.querySelector('[data-scenario-name]')?.value === 'Обновлено на сервере');
  await input('[data-scenario-name]', 'Подборка');
  await click('[data-scenario-save]');
  await settle(() => document.querySelector('[data-capture-scenario]')?.selectedOptions[0]?.textContent === 'Подборка');
  await click('[data-capture-apply]');
  await settle(() => !!document.querySelector('[data-capture-review]') &&
    document.querySelector('.capture-summary')?.textContent.includes('· 9'));
  assert.equal(await evaluate(() => document.querySelector('[data-capture-apply]').disabled), true);
  await click('[data-capture-acknowledge]');
  await click('[data-capture-apply]');
  await settle(() => document.querySelector('[data-membership-open="-1007"]')?.innerText.includes('Подборка'));
  await input('[data-chat-filter]', 'scenario');
  await waitForId('-1001');
  assert.deepEqual(await readIds(), ['-1001', '-1007']);
  await input('[data-chat-filter]', '');
  await waitForId('-1002');
}

export async function checkSessionTargets({ click, settle, evaluate, resizeTo, press, pressEscape }, targets, detailRequests) {
  const row = id => targets.find(target => target.id === id);
  Object.assign(row('2'), { accountName: 'archive', status: 'joined' });
  Object.assign(row('3'), { accountName: 'archive', status: 'assigned' });
  Object.assign(row('5'), { accountName: 'desktop', status: 'failed' });
  for (const target of targets.filter(target => Number(target.id) >= 34)) {
    Object.assign(target, { accountName: 'desktop', status: 'assigned' });
  }
  row('59').status = 'joining';
  row('58').status = 'awaiting_approval';

  // These Telegram memberships were never added to the server's join queue.
  const readIds = () => evaluate(() => [...document.querySelectorAll('[data-session-target-id]')]
    .map(item => item.dataset.sessionTargetId));
  const waitForId = id => settle(value => !!document.querySelector('[data-session-target-id="' + value + '"]'), id);
  const count = name => evaluate(name => document.querySelector('[data-session-row="' + name + '"] [data-session-count]').textContent, name);
  const state = name => evaluate(name => document.querySelector('[data-session-row="' + name + '"] [data-session-state]').textContent.trim(), name);
  const close = async name => {
    await click('[data-session-targets-close]');
    await settle(name => !document.querySelector('dialog[open]') &&
      document.activeElement.dataset.sessionTargetsToggle === name, name);
  };
  assert.match(await count('desktop'), /\b26\b/);
  assert.match(await count('empty'), /\b0\b/);
  assert.match(await count('unsynced'), /нет данных/i);
  assert.equal(await state('desktop'), 'Активна');
  await click('[data-session-row="desktop"] .health-trigger');
  await settle(() => document.querySelector('.session-health dialog')?.matches(':modal'));
  assert.match(await evaluate(() => document.querySelector('.session-metrics').innerText), /137/);
  assert.match(await evaluate(() => document.querySelector('.session-metrics').innerText), /17 из 33/);
  const metrics = await evaluate(() => document.querySelector('.session-metrics').innerText);
  assert.match(metrics, /4 \/ 9/);
  assert.match(metrics, /340 с/);
  assert.match(metrics, /10 \/ 30 \/ 51 \/ 90/);
  assert.match(metrics, /Среднее ожидание в очереди, мс\s+645/);
  assert.match(metrics, /Интервал запросов аккаунта, мс\s+2000 · Восстановление после FloodWait/);
  assert.match(metrics, /Среднее время ответа, мс\s+87/);
  assert.match(metrics, /Объединённые обращения\s+18/);
  assert.match(metrics, /Свободное время планировщика за минуту\s+0%/);
  assert.match(metrics, /Ожидание в очереди сессии за час · P90, мс\s+25/);
  await evaluate(() => document.querySelector('[data-session-row="desktop"] .session-reads summary').focus());
  await press('Enter', 13);
  await settle(() => document.querySelector('.session-reads[open]'));
  const reads = await evaluate(() => document.querySelector('.session-reads').innerText);
  assert.match(reads, /Страницы с изменениями\s+13 · 65%/);
  assert.match(reads, /Пустые страницы\s+5 · 25%/);
  assert.match(reads, /Повторные страницы\s+2 · 10%/);
  assert.match(reads, /Попадания в кеш\s+13/);
  await click('[data-session-row="desktop"] .session-usage summary');
  assert.deepEqual(await evaluate(() => [...document.querySelectorAll('.session-usage dd')].map(node => node.innerText)),
    ['12', '5', '16', '1', '7', '9', '3', '31', '4', '2']);
  assert.match(metrics, /Пауза из-за нагрузки/);
  assert.match(await evaluate(() => document.querySelector('[data-session-row="desktop"] .health-trigger').innerText),
    /Проверка комментариев отложена/);
  pressEscape();
  await settle(() => !document.querySelector('.session-health dialog[open]'));
  assert.equal(await state('archive'), 'Неактивна');
  await click('[data-session-filter="inactive"]');
  await settle(() => !document.querySelector('[data-session-row="desktop"]') &&
    !!document.querySelector('[data-session-row="archive"]'));
  await evaluate(() => {
    const input = document.querySelector('[data-session-search]');
    input.value = 'DESK';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle(() => !!document.querySelector('[data-session-reset]'));
  await click('[data-session-filter="active"]');
  await settle(() => document.querySelectorAll('[data-session-row]').length === 1 &&
    !!document.querySelector('[data-session-row="desktop"]'));
  await click('[data-session-filter="inactive"]');
  await click('[data-session-reset]');
  await settle(() => !!document.querySelector('[data-session-row="desktop"]') &&
    !!document.querySelector('[data-session-row="archive"]'));
  await resizeTo(1000, 680);
  const buttonPositions = await evaluate(() => [...document.querySelectorAll('[data-session-targets-toggle]')]
    .map(button => Math.round(button.getBoundingClientRect().left)));
  assert.equal(new Set(buttonPositions).size, 1);
  await evaluate(() => document.querySelector('[data-session-targets-toggle="desktop"]').focus());
  await click('[data-session-targets-toggle="desktop"]');
  await waitForId('-1001');
  assert.equal(await evaluate(() => document.querySelector('dialog[data-session-targets]').matches(':modal')), true);
  assert.deepEqual(detailRequests, []);
  assert.equal((await readIds()).length, 6);
  assert.match(await evaluate(() => document.querySelector('[data-session-target-id="-1001"]').innerText), /Группа до подключения 0/);
  assert.match(await evaluate(() => document.querySelector('[data-session-target-id="-1001"]').innerText), /История проверена/);
  await click('[data-session-page="next"]');
  await waitForId('-1007');
  assert.deepEqual(await readIds(), ['-1007', '-1008', '-1009', '-1010', '-1011', '-1012']);
  await click('[data-session-page="previous"]');
  await waitForId('-1001');
  await checkCaptureControls({ click, settle, evaluate, waitForId, readIds });
  // Open the card in the same turn as the input, before the debounced search runs.
  await evaluate(() => {
    const search = document.querySelector('[data-chat-search]');
    search.value = 'подключения 0';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-membership-open="-1001"]').click();
  });
  await settle(() => document.querySelectorAll('[data-membership-open]').length === 1 &&
    document.querySelector('[data-membership-detail="-1001"]')?.innerText.includes('Читаем и обсуждаем книги'));
  const details = await evaluate(() => document.querySelector('[data-membership-detail="-1001"]').innerText);
  assert.match(details, /-1001/);
  assert.match(details, /132/);
  assert.match(details, /администратор/i);
  assert.deepEqual(detailRequests, [{ accountName: 'desktop', chatId: '-1001' }]);
  await click('[data-open-capture]');
  await settle(() => document.querySelector('[data-capture-scenario]')?.value === '3');
  await resizeTo(360, 600);
  assert.equal(await evaluate(() => {
    const panel = document.querySelector('[data-chat-capture]');
    return panel.scrollWidth <= panel.clientWidth;
  }), true);
  await evaluate(() => {
    const select = document.querySelector('[data-capture-mode]');
    select.value = 'paused';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await click('[data-capture-apply]');
  await settle(() => document.querySelector('[data-membership-open="-1001"] .paused')?.innerText.includes('На паузе'));
  await evaluate(() => {
    const search = document.querySelector('[data-chat-search]');
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await waitForId('-1002');
  await click('[data-membership-open="-1001"]');
  await settle(() => !!document.querySelector('[data-membership-detail="-1001"]'));
  await resizeTo(360, 600);
  assert.equal(await evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    return dialog.scrollWidth <= dialog.clientWidth && dialog.getBoundingClientRect().right <= innerWidth;
  }), true);
  await click('[data-membership-back]');
  await waitForId('-1001');
  await settle(() => document.querySelectorAll('[data-session-target-id]').length === 3);
  await settle(() => document.activeElement.dataset.membershipOpen === '-1001');
  assert.equal(await evaluate(() => {
    const list = document.querySelector('.membership-overview');
    return list.scrollHeight <= list.clientHeight && list.scrollWidth <= list.clientWidth;
  }), true);
  await click('[data-membership-open="-1002"]');
  await settle(() => !!document.querySelector('[data-membership-leave="-1002"]'));
  await click('[data-membership-leave="-1002"]');
  await settle(() => document.querySelector('dialog[data-target-confirm]')?.innerText.includes('«desktop» (ID 42)') &&
    document.activeElement.matches('[data-target-confirm-cancel]'));
  await pressEscape();
  await settle(() => !document.querySelector('dialog[data-target-confirm]') &&
    document.querySelector('dialog[data-session-targets]')?.matches(':modal'));
  await click('[data-membership-leave="-1002"]');
  await click('[data-target-confirm-submit]');
  await settle(() => !document.querySelector('[data-membership-detail], [data-session-target-id="-1002"]')
    && !!document.querySelector('[data-session-target-id="-1004"]'));
  await settle(() => document.activeElement.matches('[data-session-targets-close]'));
  await click('[data-session-refresh]');
  await settle(() => document.querySelector('[data-session-target-id="-1001"]')?.innerText.includes('Новое имя группы'));
  await click('#session-desktop-tab-waiting');
  await waitForId('59');
  assert.deepEqual(await readIds(), ['59', '58', '57']);
  await click('[data-session-page="next"]');
  await waitForId('56');
  assert.deepEqual(await readIds(), ['56', '55', '54']);
  await click('[data-session-page="previous"]');
  await waitForId('59');
  assert.equal(await evaluate(() => {
    const main = document.querySelector('main');
    return main.scrollWidth <= main.clientWidth;
  }), true);

  // A saved, offline account can read its own records without connecting.
  pressEscape();
  await settle(() => !document.querySelector('dialog[open]') && document.activeElement.dataset.sessionTargetsToggle === 'desktop');
  await evaluate(() => document.querySelector('[data-session-targets-toggle="archive"]').focus());
  await click('[data-session-targets-toggle="archive"]');
  await waitForId('-202');
  assert.deepEqual(await readIds(), ['-202']);
  assert.match(await evaluate(() => document.querySelector('[data-session-target-id="-202"]').innerText), /@archive_news/);
  assert.ok(await evaluate(() => document.querySelector('[data-membership-sync-state="offline"] time')?.dateTime));
  await click('[data-membership-open="-202"]');
  await settle(() => document.querySelector('[data-membership-detail="-202"]')?.innerText.includes('Выпуски из архива.'));
  assert.equal(await evaluate(() => document.querySelector('#membership-link').value), 'https://t.me/archive_news');
  assert.ok(await evaluate(() => document.querySelector('[data-membership-source="cached"] time')?.dateTime));
  await click('[data-membership-back]');
  await waitForId('-202');
  await click('#session-archive-tab-waiting');
  await waitForId('3');
  assert.deepEqual(await readIds(), ['3']);
  row('3').status = 'joined';
  await click('[data-session-refresh]');
  await settle(() => !document.querySelector('[data-session-target-id="3"]') &&
    !document.querySelector('[data-session-refresh]').disabled);
  assert.deepEqual(await readIds(), []);
  await click('#session-archive-tab-joined');
  await waitForId('-202');
  assert.deepEqual(await readIds(), ['-202']);
  await close('archive');
  await evaluate(() => document.querySelector('[data-session-targets-toggle="unsynced"]').focus());
  await click('[data-session-targets-toggle="unsynced"]');
  await settle(() => document.querySelector('[data-membership-sync-state="offline"]')?.innerText.includes('Подключите сессию'));
  assert.deepEqual(await readIds(), []);
  await close('unsynced');
}
