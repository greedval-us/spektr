import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { shell, Notification } from 'electron';

export async function checkMatches({ click, evaluate, settle, waitForPage, resizeTo, press: pressKey }, window) {
  const badge = count => settle(value => {
    const el = document.querySelector('#app-sidebar .nav-unread-count');
    return value === '0' ? !el : el?.checkVisibility() && el.textContent.trim() === value;
  }, count, 14000);
  await badge('2');
  await click('#app-sidebar [aria-label="Совпадения"]');
  await waitForPage('Совпадения');
  await settle(() => !!document.querySelector('[data-match-id="41"]'), null, 12000);
  // The server exposes the comment on the next request without any user action.
  await settle(() => !!document.querySelector('[data-match-id="55"]'), null, 16000);
  assert.equal(await evaluate(() => document.querySelector('[data-match-id="41"] .match-kind').textContent.trim()), 'Пост');
  assert.equal(await evaluate(() => document.querySelector('[data-match-id="55"] .match-kind').textContent.trim()), 'Комментарий');
  await settle(() => document.querySelector('[data-match-id="55"] .match-author img.ready')?.naturalWidth === 1);
  assert.equal(await evaluate(() => document.querySelector('[data-match-id="41"] .match-author .portrait').textContent.trim()), 'Р');
  // Inspect the exact clipboard payloads without replacing the desktop user's clipboard.
  await evaluate(() => {
    window.copiedValues = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async value => window.copiedValues.push(value) },
    });
  });
  try {
    for (const target of ['.match-avatar', 'small']) {
      await click('[data-match-id="55"] .match-author ' + target);
      await settle(() => document.querySelector('.author-card:modal')?.textContent.includes('@olga_city'));
      assert.equal(await evaluate(() => document.querySelectorAll('dialog:modal').length), 1);
      await click('.author-card [aria-label="Копировать Telegram ID"]');
      await click('.author-card [aria-label="Копировать имя пользователя"]');
      await click('.author-card .dialog-dismiss');
      await settle(() => !document.querySelector('dialog:modal'));
    }
    assert.deepEqual(await evaluate(() => window.copiedValues), ['90555', '@olga_city', '90555', '@olga_city']);
  } finally {
    await evaluate(() => { delete navigator.clipboard; delete window.copiedValues; });
  }
  await click('[data-match-id="41"] .match-author');
  await settle(() => !!document.querySelector('.author-card:modal'));
  assert.equal(await evaluate(() => document.querySelectorAll('.author-card dd button').length), 0);
  await click('.author-card .dialog-dismiss');
  await click('[data-match-id="55"] .match-chat');
  await settle(() => document.querySelector('dialog:modal article[aria-current]')?.textContent.includes('Запишите'));
  assert.equal(await evaluate(() => document.querySelectorAll('dialog:modal article').length), 2);
  await settle(() => document.querySelector('article[aria-current] .portrait img.ready')?.naturalWidth === 1);
  assert.equal(await evaluate(() => document.querySelector('article .portrait').textContent.trim()), 'Р');
  await click('article[aria-current] .author');
  await settle(() => document.querySelector('.author-card .portrait img.ready')?.naturalWidth === 1);
  await settle(() => document.querySelector('.author-card')?.textContent.includes('@olga_city'));
  assert.ok(await evaluate(() => document.querySelector('.author-card').textContent.includes('90555')));
  await click('.author-card .dialog-dismiss');
  assert.equal(await evaluate(() => document.querySelector('.conversation-dialog h2').innerText), 'Чат городской библиотеки');
  assert.equal(await evaluate(() => document.querySelector('.modes [aria-pressed=true]').innerText), 'Комментарии к посту');
  await click('.jump-post');
  await settle(() => document.querySelector('.conversation-dialog section').scrollTop < 65);
  await click('.return');
  await settle(() => document.querySelector('.conversation-dialog section').scrollTop > 65);
  await evaluate(() => document.querySelector('.modes [data-scope="thread"]').focus());
  await pressKey('Tab', 9);
  assert.ok(await evaluate(() => document.activeElement.matches('.modes [data-scope="group"]')));
  await pressKey('Enter', 13);
  await settle(() => document.querySelector('.modes [data-scope=group]')?.ariaPressed === 'true');
  assert.ok(await evaluate(() => document.querySelector('.conversation-dialog section').innerText.includes('читальный зал')));
  assert.equal(await evaluate(() => !!document.querySelector('.jump-post')), false);
  await click('.modes [data-scope="thread"]');
  await settle(() => document.querySelector('.modes [data-scope=thread]')?.ariaPressed === 'true');
  assert.equal(await evaluate(() => document.querySelectorAll('.conversation-dialog [data-message="70"]').length), 1);
  assert.equal(await evaluate(() => !!document.querySelector('[data-message="76"]')), false);
  await click('.conversation-dialog .resize');
  await settle(() => document.querySelector('.conversation-dialog.expanded')?.checkVisibility());
  await click('.conversation-dialog .resize');
  await click('dialog:modal .dialog-dismiss');
  await click('[data-match-id="55"] .match-author');
  await click('.author-card .author-matches');
  await settle(() => document.querySelector('.match-tabs .selected .tab-name')?.textContent === '@olga_city'
    && !!document.querySelector('[data-match-id="54"]'));
  assert.deepEqual(await evaluate(() => [...document.querySelectorAll('[data-match-id]')].map(row => row.dataset.matchId)), ['55', '54']);
  await click('.match-tabs [aria-label="Закрыть @olga_city"]');
  await settle(() => !!document.querySelector('[data-match-id="41"]'));
  await click('[data-match-id="41"] .match-chat');
  await settle(() => document.querySelector('dialog:modal .notice')?.textContent.includes('Сообщение не найдено'));
  assert.equal(await evaluate(() => document.querySelector('dialog:modal').textContent.includes('Соседнее сообщение')), false);
  await click('dialog:modal .notice button:last-child');
  await settle(() => document.querySelector('dialog:modal .notice')?.textContent.includes('Чат недоступен'));
  await click('dialog:modal .notice .action-primary');
  await settle(() => document.querySelector('#match-details-41:modal')?.innerText.includes('Встреча в библиотеке'));
  assert.equal(await evaluate(() => document.querySelector('#match-details-41 .match-details h3').textContent.trim()), 'Пост');
  await click('#match-details-41 .dialog-dismiss');
  await badge('3');
  const toggle = '[data-match-id="55"] .match-toggle button:last-child';
  assert.equal(await evaluate(() => !!document.querySelector('#match-details-55:modal')), false);
  assert.equal(await evaluate(() => document.querySelector('[data-match-id="55"] .match-extra').textContent), '+1');
  await click('[data-match-id="55"] .match-body');
  await settle(() => document.querySelector('#match-details-55')?.matches(':modal'));
  await checkTelegramLinks({ click, settle, evaluate });
  if (process.env.SPEKTR_TEST_CONVERSATION) return;
  await click('#match-details-55 .review button');
  assert.equal(await evaluate(() => !!document.querySelector('#match-details-55 .review select')), false);
  await click('#match-details-55 .review input[type="checkbox"]');
  await click('#match-details-55 .dialog-dismiss');
  await click('[data-match-id="41"] .match-toggle button:last-child');
  await settle(() => document.querySelector('#match-details-41')?.matches(':modal'));
  await click('#match-details-41 .dialog-dismiss');
  assert.equal(await evaluate(() => document.querySelector('#match-details-55').checkVisibility()), false);
  await click(toggle);
  assert.equal(await evaluate(() => document.querySelector('#match-details-41').checkVisibility()), false);
  assert.equal(await evaluate(() => document.querySelector('#match-details-55 .review input[type="checkbox"]').checked), true);
  await click('#match-details-55 .review .action-button');
  await settle(() => document.querySelector('#match-details-55 .review')?.innerText.includes('★'));
  const row = await evaluate(() => {
    const tr = document.querySelector('#match-details-55');
    return { text: tr.innerText, reasons: [...tr.querySelectorAll('.match-reason')].map(el => el.innerText),
      links: [...tr.querySelectorAll('[data-match-link]')].map(el => el.dataset.matchLink).sort() };
  });
  assert.match(row.text, /Запишите меня на встречу/);
  await settle(() => document.querySelectorAll('[data-match-id="55"] .match-body mark').length === 2);
  assert.deepEqual(await evaluate(() => [...document.querySelectorAll('[data-match-id="55"] .match-body mark')]
    .map(mark => mark.textContent)), ['встречу', 'встречи']);
  // Focus, page polling, conversation and details have not submitted any read receipts.
  assert.equal(await evaluate(() => document.querySelectorAll('.match-unread .match-read:enabled').length), 2);
  assert.ok(row.reasons.some(text => text.includes('встреча') && text.includes('Афиша') && text.includes('2')));
  assert.ok(row.reasons.some(text => text.includes('90555') && text.includes('Контакты') && text.includes('8')));
  assert.deepEqual(row.links, ['comment', 'post']);
  await click('#match-details-55 .dialog-dismiss');
  await settle(() => !document.querySelector('dialog:modal'));
  await click('[data-match-id="55"] .match-read');
  await badge('2');
  await settle(() => document.querySelector('[data-match-id="55"] .match-read')?.title === 'Отметить непрочитанным');
  assert.equal(await evaluate(() => !!document.querySelector('dialog:modal')), false);
  await click('[data-match-id="55"] .match-read');
  await badge('3');
  await settle(() => document.querySelector('[data-match-id="55"].match-unread .match-read')?.title === 'Прочитать');
  await click('[data-match-id="55"] .match-read');
  await badge('2');
  assert.ok(await evaluate(() => document.querySelector('[data-match-id="41"]').classList.contains('match-unread')));
  await click('.unread-toggle');
  await settle(() => !!document.querySelector('[data-match-id="41"]') && !document.querySelector('[data-match-id="55"]'));
  await click('[data-match-id="41"] .match-read');
  await badge('1');
  await settle(() => !document.querySelector('[data-match-id="41"]'));
  await click('.unread-toggle');
  await settle(() => !!document.querySelector('[data-match-id="55"]'));
  async function fill(selector, value) {
    await evaluate(([selector, value]) => {
      const input = document.querySelector(selector);
      input.value = value;
      input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    }, [selector, value]);
  }
  await click('#app-sidebar [aria-label="Настройки"]');
  await waitForPage('Настройки');
  await click('#settings-tab-general');
  const received = [];
  let notification;
  mock.method(shell, 'beep', () => received.push('sound'));
  mock.method(Notification, 'isSupported', () => true);
  mock.method(Notification.prototype, 'show', function () {
    notification = this;
    received.push({ body: this.body, silent: this.silent });
  });
  await click('.priority-preferences');
  await settle(() => document.querySelectorAll('.priority input[type=color]').length === 3);
  await evaluate(() => {
    const picker = document.querySelector('.priority input');
    picker.value = '#d470ca';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle(() => document.querySelector('.priority button')?.disabled === false);
  await click('.priority .channels label:first-child input');
  await click('.priority .channels label:last-child input');
  await settle(() => document.querySelectorAll('.priority input:checked').length === 2);
  await click('.dialog-dismiss');
  await settle(() => !document.querySelector('dialog:modal'));
  window.close();
  for (let i = 0; i < 50 && window.isVisible(); i++) await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(window.isDestroyed(), false);
  assert.equal(window.isVisible(), false);
  for (let i = 0; i < 80 && !notification; i++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(notification);
  assert.equal(window.isVisible(), false);
  notification.emit('click');
  for (let i = 0; i < 50 && !window.isVisible(); i++) await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(window.isVisible(), true);
  await click('#app-sidebar [aria-label="Совпадения"]');
  await waitForPage('Совпадения');
  await settle(() => document.querySelector('[data-match-id="55"]')?.style.getPropertyValue('--priority-color') === '#d470ca');
  await click(toggle);
  assert.equal(await evaluate(() => document.querySelectorAll('#match-details-55 .priority-marker').length), 1);
  await click('#match-details-55 .dialog-dismiss');
  await fill('#matches-order', 'priority');
  await settle(() => !!document.querySelector('[data-match-id="55"]'));
  await resizeTo(1280, 800);
  await click('[data-sort="priority"]');
  await settle(() => document.querySelector('th.match-rank')?.getAttribute('aria-sort') === 'ascending');
  await settle(() => document.querySelector('[data-match-id]')?.dataset.matchId === '41');
  await click('.match-order button');
  await settle(() => document.querySelector('[data-match-id]')?.dataset.matchId === '55');
  await fill('#matches-order', '');
  const press = (keyCode, modifiers = []) => {
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
    window.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
  };
  press('F', ['control']);
  await settle(() => document.activeElement.id === 'matches-search');
  await click('.filter-trigger');
  await settle(() => !!document.querySelector('.advanced dialog:modal'));
  press('F', ['control']);
  await settle(() => document.activeElement.matches('#matches-collection input[type="search"]'));
  await fill('#matches-collection input[type="search"]', 'афиша');
  press('Escape');
  await settle(() => document.activeElement.matches('dialog:modal #matches-collection input[type="search"]') &&
    !document.activeElement.value);
  await click('.period-shortcuts [data-days="7"]');
  assert.ok(await evaluate(() => {
    const [start, end] = document.querySelectorAll('.period input');
    return end.valueAsNumber - start.valueAsNumber === 6 * 86400000 &&
      document.querySelector('[data-days="7"]').ariaPressed === 'true';
  }));
  await click('.period-shortcuts [data-days="7"]');
  assert.ok(await evaluate(() => [...document.querySelectorAll('.period input')].every(input => !input.value)));
  await resizeTo(620, 320);
  assert.ok(await evaluate(() => {
    const dialog = document.querySelector('.advanced dialog:modal');
    const body = dialog.querySelector('.detail-content');
    return dialog.scrollHeight === dialog.clientHeight && body.scrollWidth <= body.clientWidth &&
      dialog.querySelector('.dialog-footer').getBoundingClientRect().bottom <= innerHeight;
  }), 'В низком окне прокручивается только содержимое фильтров.');
  await click('#matches-collection [data-directory-page="next"]');
  await click('#matches-collection input[value="Проекты"]');
  await click('#matches-collection .view:nth-child(2)');
  assert.deepEqual(await evaluate(() => [...document.querySelectorAll('#matches-collection .options bdi')].map(el => el.textContent)), ['Проекты']);
  await click('#matches-collection .view:first-child');
  await fill('#matches-collection input[type="search"]', 'проекты');
  await resizeTo(360, 600);
  await settle();
  assert.ok(await evaluate(() => {
    const dialog = document.querySelector('.advanced dialog');
    const option = dialog.querySelector('input[value="Проекты"]');
    const body = dialog.querySelector('.detail-content');
    const apply = dialog.querySelector('.dialog-footer .action-primary');
    return option.checked && option.checkVisibility() && body.scrollWidth <= body.clientWidth &&
      dialog.scrollHeight <= dialog.clientHeight && apply.getBoundingClientRect().bottom <= innerHeight &&
      apply.form === dialog.querySelector('form');
  }), 'Коллекция без совпадений остаётся выбранной и доступной в узком окне.');
  await click('#matches-collection summary');
  await settle(() => !document.querySelector('#matches-collection .options').checkVisibility());
  await click('#matches-collection summary');
  assert.equal(await evaluate(() => document.querySelector('#matches-collection input[value="Проекты"]').checked), true);
  await click('.advanced .dialog-dismiss');
  await click('button[aria-controls="app-sidebar"]');
  await settle(() => document.querySelector('button[aria-controls="app-sidebar"]').ariaExpanded === 'true');
  assert.ok(await evaluate(() => {
    const root = document.documentElement;
    const { fontSize, fontFamily } = root.dataset;
    try {
      root.dataset.fontSize = 'extra-large';
      root.dataset.fontFamily = 'verdana';
      return ['main', '.workspace-panel', '.match-results'].every(selector => {
        const pane = document.querySelector(selector);
        return pane.scrollWidth <= pane.clientWidth;
      });
    } finally {
      root.dataset.fontSize = fontSize;
      root.dataset.fontFamily = fontFamily;
    }
  }), 'В узкой ленте с крупным текстом и раскрытым меню нет горизонтальной прокрутки.');
  await resizeTo(1280, 800);
  await click('.filter-trigger');
  assert.equal(await evaluate(() => document.querySelector('#matches-collection input[type="search"]').value), '');
  assert.ok(await evaluate(() => !!document.querySelector('#matches-collection input[value="Афиша"]')));
  for (const format of ['xlsx', 'csv']) {
    await evaluate(extension => {
      const original = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        HTMLAnchorElement.prototype.click = original;
        document.body.dataset.exportResult = this.download.endsWith(extension) && this.href.startsWith('blob:') ? extension : 'invalid';
      };
      const buttons = document.querySelectorAll('.advanced .filter-extras > .tools button');
      buttons[extension === 'xlsx' ? 0 : 1].click();
    }, format);
    await settle(extension => document.body.dataset.exportResult === extension ||
      document.querySelector('.advanced .settings-error'), format);
    assert.equal(await evaluate(() => document.querySelector('.advanced .settings-error')?.textContent ||
      document.body.dataset.exportResult), format);
  }
  assert.equal(await evaluate(() => document.querySelector('#matches-kind').checkVisibility()), true);
  assert.equal(await evaluate(() => document.querySelector('#matches-kind option[value="message"]').textContent), 'Сообщения и посты');
  const applyFilters = () => click('.advanced .dialog-footer .action-primary');
  await fill('#matches-kind', 'comment');
  await click('.advanced .dialog-dismiss');
  await click('.filter-trigger');
  assert.equal(await evaluate(() => document.querySelector('#matches-kind').value), '');
  await fill('#matches-kind', 'comment');
  await applyFilters();
  await settle(() => document.querySelector('.filter-trigger strong')?.textContent === '1');
  assert.equal(await evaluate(() => document.querySelector('#matches-kind').checkVisibility()), false);
  await click('.filter-trigger');
  await settle(() => !!document.querySelector('[data-match-id="55"]') && !document.querySelector('[data-match-id="41"]'));
  await click('#matches-collection input[value="Контакты"]');
  await applyFilters();
  await fill('#matches-search', 'библиотеке');
  const empty = () => settle(() => [...document.querySelectorAll('main [role="status"]')].some(el =>
    el.textContent.includes('По выбранным условиям совпадений нет.')));
  await empty();
  await fill('#matches-search', 'запишите');
  await settle(() => !!document.querySelector('[data-match-id="55"]'));
  await click('.criterion[aria-label*="Комментарии"]');
  await settle(() => document.querySelectorAll('.criterion').length === 1);
  assert.equal(await evaluate(() => document.querySelector('#matches-search').value), 'запишите');
  await click('.filter-trigger');
  await fill('#matches-kind', 'comment');
  await click('#matches-collection input[value="Афиша"]');
  assert.equal(await evaluate(() => document.querySelectorAll("#matches-collection input:checked").length), 2);
  await applyFilters();
  await settle(() => !!document.querySelector('[data-match-id="55"]'));
  await resizeTo(480, 640);
  assert.equal(await evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await badge('1');
  assert.equal(await evaluate(() => document.querySelector('.match-found time').dateTime), '2026-12-09T12:34:56Z');
  assert.equal(await evaluate(() => document.querySelector('.match-time time').dateTime), '2026-12-08T16:00:00Z');
  assert.ok(await evaluate(() => document.querySelector('.match-time time').checkVisibility()));
  await click('.match-tabs > .action-button');
  await fill('.match-size select', '100');
  await fill('#matches-search', 'другое');
  await empty();
  const selectTab = async index => {
    const selector = '.match-tabs .tab-picker';
    assert.equal(await evaluate(sel => document.querySelector(sel).checkVisibility(), selector), true);
    await fill(selector, await evaluate(i => document.querySelector('.tab-picker').options[i].value, index));
  };
  await selectTab(0);
  await settle(() => document.querySelector('#matches-search').value === 'запишите' &&
    document.querySelector('.match-size select').value === '25' && !!document.querySelector('[data-match-id="55"]'));
  await selectTab(1);
  await settle(() => document.querySelector('.match-size select').value === '100');
  await click('.match-tabs .selected button:last-child');
  await click('.active-filters .filter-reset');
  await settle(() => !document.querySelector('.active-filters') && document.querySelector('#matches-search').value === 'запишите');
  await click('.match-toolbar .clear-search');
  await settle(() => document.activeElement.id === 'matches-search' && !document.activeElement.value);
  await click('.filter-trigger');
  await click('.advanced .dialog-footer button[type="button"]');
  await settle(() => !document.querySelector('.filter-trigger strong') && !document.querySelector('#matches-kind').value &&
    !document.querySelector('#matches-collection input:checked') && !document.querySelector('#matches-priority'));
  if (await evaluate(() => !!document.querySelector('.advanced dialog[open]'))) await click('.advanced .dialog-dismiss');
  await click('.match-tabs > .action-button');
  await fill('#matches-search', 'длинное');
  await settle(() => document.querySelector('.match-tabs .selected .tab-unread')?.textContent === '1');
  await click('.unread-toggle');
  await settle(() => document.querySelector('.unread-toggle').getAttribute('aria-pressed') === 'true');
  assert.equal(await evaluate(() => !!document.querySelector('.match-state, .advanced [aria-label="Статус"]')), false);
  await settle(() => !!document.querySelector('[data-match-id="22"]'));
  assert.equal(await evaluate(() => document.querySelector('[data-match-id="22"] .match-kind').textContent.trim()), 'Сообщение в чате');
  await click('[data-match-id="22"] .match-chat');
  await settle(() => document.querySelector('.conversation-dialog [aria-current]')?.textContent.includes('Встреча в мае'));
  assert.equal(await evaluate(() => !!document.querySelector('.conversation-dialog :is(.modes, .jump-post)')), false);
  assert.deepEqual(await evaluate(() => [...document.querySelectorAll('.conversation-dialog article')]
    .map(row => row.dataset.message)), ['21', '22', '23']);
  assert.ok(await evaluate(() => document.querySelector('.conversation-dialog [aria-current] .quote')
    ?.textContent.includes('Когда встречаемся?')));
  assert.equal(await evaluate(() => document.querySelector('.conversation-dialog h2').innerText), 'Городской чат');
  await click('.conversation-dialog [aria-current] .quote');
  await settle(() => document.activeElement.matches('.conversation-dialog section') &&
    document.querySelector('[data-message="21"]').getBoundingClientRect().top >= document.activeElement.getBoundingClientRect().top);
  await click('.conversation-dialog .dialog-dismiss');
  await click('[data-match-id="22"] .match-body');
  await settle(() => document.querySelector('#match-details-22')?.matches(':modal'));
  assert.equal(await evaluate(() => document.querySelector('#match-details-22 .match-details h3').textContent.trim()), 'Сообщение в чате');
  assert.equal(await evaluate(() => document.querySelector('#match-details-22 .match-links button').textContent.trim()), 'Открыть сообщение');
  await badge('1');
  await click('#match-details-22 .dialog-dismiss');
  await settle(() => !document.querySelector('dialog:modal'));
  await click('.mark-all');
  await click('dialog:modal .dialog-footer button:first-child');
  await settle(() => !document.querySelector('dialog:modal'));
  assert.ok(await evaluate(() => document.querySelector('[data-match-id="22"] .match-read:enabled')?.checkVisibility()));
  await badge('1');
  await click('.mark-all');
  await click('dialog:modal .dialog-footer .action-primary');
  await badge('0');
  await settle(() => !document.querySelector('[data-match-id="22"]'));
  await settle(() => document.querySelector('.match-tabs .selected .tab-unread')?.textContent === '0');
  await resizeTo(1280, 800);
  await click('.match-tabs .tab-name');
  assert.equal(await evaluate(() => document.querySelector('.unread-toggle').getAttribute('aria-pressed')), 'false');
  await settle(() => document.querySelector('[data-matches-page="next"]')?.disabled === false);
  await click('[data-matches-page="next"]');
  await settle(() => !!document.querySelector('[data-match-id="22"]'));
  await evaluate(() => document.querySelector('[data-match-id="22"]').scrollIntoView({ block: 'center' }));
  await badge('0');
  await settle(() => document.querySelector('.match-tabs div:not(.selected) .tab-unread')?.textContent === '0');
  await click('.match-tabs div:not(.selected) button:last-child');
  assert.ok(await evaluate(() => {
    const preview = document.querySelector('[data-match-id="22"] .match-preview');
    return preview.clientHeight <= Math.ceil(parseFloat(getComputedStyle(preview).lineHeight) * 2);
  }));
  await click('[data-match-id="22"] .match-toggle button:last-child');
  assert.ok(await evaluate(() => document.querySelector('#match-details-22 .match-body').textContent.endsWith('Конец сообщения.')));
  assert.equal(await evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const countReasons = () => evaluate(() => document.querySelectorAll('#match-details-22 .match-reason').length);
  assert.equal(await countReasons(), 5);
  await click('#match-details-22 [data-more-reasons]');
  assert.equal(await countReasons(), 7);
  await click('#match-details-22 [data-more-reasons]');
  assert.equal(await countReasons(), 5);
  await click('#match-details-22 .dialog-dismiss');
  await fill('#matches-order', 'priority');
  await settle(() => !!document.querySelector('[data-match-id="55"]'));
  await click('.match-order button');
  await settle(() => document.querySelector('[data-match-id]')?.dataset.matchId === '41');
  await click('.match-tabs > .action-button');
  await click('.match-tabs [aria-label="Переименовать вкладку"]');
  await fill('.match-tabs input', 'Новости');
  await evaluate(() => document.querySelector('.match-tabs input').blur());
  await fill('.match-size select', '50');
  await fill('#matches-search', 'библиотеке');
  await settle(() => document.querySelector('.match-tabs .selected .tab-name')?.textContent === 'Новости' &&
    document.querySelector('[data-match-id]')?.dataset.matchId === '41');
  for (let i = 0; i < 70 && received.length < 2; i++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.deepEqual(received, ['sound', { body: 'Сработок: 2 · Максимальный приоритет: 8', silent: true }]);
}

async function checkTelegramLinks({ click, settle, evaluate }) {
  const opened = [];
  const external = mock.method(shell, 'openExternal', async url => opened.push(url));
  try {
    const openLink = async kind => {
      await click('#match-details-55 [data-match-link="' + kind + '"]');
      await settle(() => document.querySelectorAll('#match-details-55 [data-match-link]:enabled').length === 2);
    };
    await openLink('post');
    await settle(() => document.querySelector('#match-details-55 [role="alert"]')?.innerText.includes('Пост не найден'));
    await openLink('comment');
    await settle(() => document.querySelector('#match-details-55 [role="alert"]')?.innerText.includes('Чат недоступен'));
    assert.deepEqual(opened, []);
    await openLink('post');
    await openLink('comment');
    assert.deepEqual(opened, ['https://t.me/city_news/41', 'https://t.me/city_news/41?comment=77']);
    assert.equal(await evaluate(() => !!document.querySelector('#match-details-55 [role="alert"]')), false);
  } finally {
    external.mock.restore();
  }
}
