import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, session } from 'electron';
import { ruleWorkbook } from '../ruleWorkbook.js';

export async function checkRules({ click: clickControl, evaluate, settle, waitForPage, resizeTo }) {
  async function click(selector) {
    await settle(selector => {
      const control = document.querySelector(selector);
      return control?.checkVisibility() && !control.disabled;
    }, selector);
    await clickControl(selector);
  }
  const phrase = '[data-rule-kind="phrase"][data-rule-id="1"]';
  const sender = '[data-rule-kind="sender"][data-rule-id="1234567890"]';
  const collection = '[data-collection-id="1"]';
  const shows = (selector, text = '') => settle(([selector, text]) => {
    const element = document.querySelector(selector);
    return element?.checkVisibility() && element.innerText.includes(text);
  }, [selector, text]);
  const value = selector => evaluate(selector => document.querySelector(selector).value, selector);
  const fill = (selector, value) => evaluate(([selector, value]) => {
    const input = document.querySelector(selector);
    if (!input?.checkVisibility() || input.disabled) throw new Error('Недоступное поле ' + selector);
    input.value = value;
    if (input.value !== value) throw new Error('Поле не принимает значение ' + value);
    const event = input instanceof HTMLSelectElement ? 'change' : 'input';
    input.dispatchEvent(new Event(event, { bubbles: true }));
  }, [selector, value]);

  await click('#app-sidebar [aria-label="Слова и ID"]');
  await waitForPage('Слова и ID');
  await click('#rules-dictionary');
  await click('.vocabulary summary');
  await shows('.vocabulary', '417260');
  await click('.vocabulary summary');
  await fill('#dictionary-lemma', 'чатбот');
  await fill('#dictionary-forms', 'чатботом, чатботами');
  await click('#dictionary-save');
  await shows('.vocabulary .words', 'чатботами');
  await click('#dictionary-close');
  await click('#rules-dictionary');
  await click('.vocabulary .words button');
  assert.equal(await value('#dictionary-forms'), 'чатботом, чатботами');
  await fill('#dictionary-forms', 'чатботами, чатботов');
  await click('#dictionary-save');
  await shows('.vocabulary .words', 'чатботов');
  await click('.vocabulary .words button');
  await click('.vocabulary .action-danger');
  await click('#dictionary-delete');
  await shows('.vocabulary', 'Здесь появятся добавленные слова');
  await click('#dictionary-close');
  await click('.preview-trigger');
  await fill('.rule-preview textarea', 'Встреча');
  await evaluate(() => document.querySelector('.rule-preview textarea').dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true })));
  await shows('.rule-preview', 'Совпадений 1');
  await click('.rule-preview .dialog-dismiss');
  await shows('#rules-new');
  await click('#rules-tab-collections');
  await click('#collection-new');
  await fill('#collection-name', 'А'.repeat(4100));
  await settle(() => document.querySelector('#collection-submit').disabled &&
    document.querySelector('#collection-name').getAttribute('aria-invalid') === 'true' &&
    !!document.querySelector('#collection-size-error'));
  await fill('#collection-name', 'Расписание');
  await click('#collection-submit');
  await shows(collection, 'Расписание');
  await click(collection + ' [data-collection-edit]');
  assert.equal(await value('#collection-name'), 'Расписание');
  await fill('#collection-name', 'Встречи');
  await click('#collection-submit');
  await shows(collection, 'Встречи');

  await click('#rules-tab-entries');
  await shows('#rules-new');
  await click('#rules-new');
  await fill('#rule-kind', 'phrase');
  await fill('#rule-value', 'время встречи');
  await fill('#rule-priority', '4');
  const initialHeight = await evaluate(() => document.querySelector('#rule-comment').clientHeight);
  await fill('#rule-comment', 'Первая строка\nВторая строка\nТретья строка');
  await settle(height => document.querySelector('#rule-comment').clientHeight > height, initialHeight);
  await fill('#rule-comment', 'Из расписания');
  await fill('#rule-collection', '1');
  await click('#rule-submit');
  await shows(phrase, 'время встречи');
  await click(phrase + ' [data-rule-edit]');
  assert.equal(await value('#rule-priority'), '4');
  assert.equal(await value('#rule-comment'), 'Из расписания');
  assert.equal(await value('#rule-collection'), '1');
  await fill('#rule-comment', 'Черновик');
  await click('#rule-submit');
  await shows('dialog [role="alert"]', 'Обновите список');
  assert.equal(await value('#rule-comment'), 'Черновик');
  await click('dialog button[type="button"]');
  await click('#rules-panel-entries .queue-refresh');
  await shows(phrase, 'Приоритет 9');
  await click(phrase + ' [data-rule-edit]');
  assert.equal(await value('#rule-priority'), '9');
  assert.equal(await value('#rule-comment'), 'Из расписания');
  await fill('#rule-value', 'начало встречи');
  await fill('#rule-priority', '7');
  await fill('#rule-comment', 'Расписание изменилось');
  await click('#rule-submit');
  await shows(phrase, 'начало встречи');
  await click('#rules-new');
  await fill('#rule-kind', 'sender');
  await fill('#rule-value', '9223372036854775808');
  await shows('dialog [role="alert"]', '9223372036854775807');
  assert.equal(await evaluate(() => document.querySelector('#rule-submit').disabled), true);
  await fill('#rule-value', '1234567890');
  await settle(() => !document.querySelector('dialog [role="alert"]') && !document.querySelector('#rule-submit').disabled);
  await fill('#rule-priority', '2');
  await fill('#rule-comment', 'Модератор');
  await click('#rule-submit');
  await shows(sender, '1234567890');

  const allCollections = await value('#rules-filter');
  await fill('#rules-filter', '1');
  await settle(phrase => !!document.querySelector(phrase)?.checkVisibility() &&
    document.querySelectorAll('[data-rule-id]').length === 1, phrase);
  await fill('#rules-filter', allCollections);
  await shows(sender, '1234567890');
  await click(sender + ' [data-rule-edit]');
  assert.equal(await value('#rule-value'), '1234567890');
  assert.equal(await value('#rule-comment'), 'Модератор');
  assert.equal(await value('#rule-priority'), '2');
  await fill('#rule-comment', 'Ведущий встречи');
  await click('#rule-submit');
  await shows(sender, 'Ведущий встречи');

  await click('#rules-tab-collections');
  await shows(collection, 'Встречи');
  await click(collection + ' [data-collection-delete]');
  await shows('[data-confirm-delete]');
  await click('[data-confirm-delete]');
  await settle(() => !document.querySelector('[data-collection-id], [data-confirm-delete]'));
  await click('#rules-tab-entries');
  await shows(phrase, 'начало встречи');
  await click(phrase + ' [data-rule-edit]');
  assert.equal(await value('#rule-collection'), '');
  assert.equal(await value('#rule-comment'), 'Расписание изменилось');
  assert.equal(await value('#rule-priority'), '7');
  await click('#rule-submit');
  await shows(phrase, 'начало встречи');

  for (const row of [phrase, sender]) {
    await click(row + ' [data-rule-delete]');
    await shows('[data-confirm-delete]');
    await click('[data-confirm-delete]');
    await settle(selector => !document.querySelector(selector) && !document.querySelector('[data-confirm-delete]'), row);
  }
  await click('#app-sidebar [aria-label="Настройки"]');
  await waitForPage('Настройки');
  await click('#app-sidebar [aria-label="Слова и ID"]');
  await waitForPage('Слова и ID');
  await shows('#rules-new');
  assert.equal(await evaluate(() => document.querySelectorAll('[data-rule-id]').length), 0);

  async function chooseFile(name, bytes) {
    await evaluate(([name, base64]) => {
      const transfer = new DataTransfer();
      const content = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
      transfer.items.add(new File([content], name));
      const input = document.querySelector('#rule-file');
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, [name, Buffer.from(bytes).toString('base64')]);
  }
  const previewRows = () => evaluate(() =>
    [...document.querySelectorAll('#rule-import-preview tbody tr')].map(row =>
      [...row.cells].map(cell => cell.textContent.trim())));
  await click('#rules-import');
  for (const format of ['xlsx', 'csv']) {
    await fill('#rule-template-format', format);
    const name = 'Шаблон слов и ID.' + format;
    const saved = join(app.getPath('userData'), name);
    const download = new Promise((resolve, reject) => {
      session.defaultSession.once('will-download', (_event, item) => {
        item.setSavePath(saved);
        item.once('done', (_event, state) => {
          if (state === 'completed') resolve(item.getFilename());
          else reject(new Error('Загрузка шаблона завершилась со статусом ' + state));
        });
      });
    });
    await click('#rule-template-download');
    assert.equal(await download, name);
    await chooseFile(name, await readFile(saved));
    await shows('dialog [role="status"]', 'слов и фраз: 2, ID: 2');
    assert.deepEqual(await previewRows(), [
      ['2', 'расписание', '—', '2', 'Новости расписания'],
      ['3', '—', '123456789', '1', 'Ведущий встречи'],
      ['4', 'начало встречи', '987654321', '0', 'Напоминание'],
    ]);
    assert.equal(await evaluate(() => document.querySelectorAll('[data-rule-id]').length), 0);
  }
  await chooseFile('ошибка.csv', 'ID\n42\n-5');
  await shows('dialog [role="alert"]', 'Строка 3');
  assert.deepEqual(await previewRows(), []);
  assert.equal(await evaluate(() => document.querySelector('#rule-import-submit').disabled), true);
  await chooseFile('список.xlsx', ruleWorkbook());
  await shows('dialog [role="status"]', 'слов и фраз: 1, ID: 2');
  assert.deepEqual(await previewRows(), [
    ['2', 'совещание', '9007199254740993', '0', '—'],
    ['4', '—', '42', '0', '—'],
  ]);
  await click('#rule-import-submit');
  await shows('#rules-panel-entries [role="status"]', 'Добавлено: 3');
  await shows('[data-rule-id="9007199254740993"]');
  await click('#rules-import');
  await chooseFile('правила.csv', [
    'Слово;ID;Приоритет;Комментарий', 'Совещание;42;9;Повтор', 'Событие;;6;Из CSV',
    ...Array(23).fill(';42;;'), '', ';43;7;"<пример>\nВторая строка"',
  ].join('\n'));
  await shows('dialog [role="status"]', 'слов и фраз: 2, ID: 25');
  assert.equal((await previewRows()).length, 25);
  const initialSize = await evaluate(() => [window.innerWidth, window.innerHeight]);
  await resizeTo(360, 600);
  assert.equal(await evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    const scroll = document.querySelector('.rule-preview-scroll');
    const body = dialog.querySelector('.import-body');
    const action = dialog.querySelector('#rule-import-submit');
    return [dialog, body, scroll].every(element => element.scrollWidth <= element.clientWidth + 1) &&
      body.scrollHeight > body.clientHeight && dialog.scrollHeight <= dialog.clientHeight + 1 &&
      action.getBoundingClientRect().bottom <= innerHeight;
  }), true);
  await click('[data-rule-preview-page="next"]');
  assert.deepEqual(await previewRows(), [['28', '—', '43', '7', '<пример>\nВторая строка']]);
  await click('[data-rule-preview-page="previous"]');
  assert.equal((await previewRows())[0][0], '2');
  await click('[data-rule-preview-page="next"]');
  await resizeTo(...initialSize);
  await click('#rule-import-submit');
  await shows('#rules-panel-entries [role="status"]', 'Добавлено: 2. Пропущено повторов: 25.');
  await shows('[data-rule-id="43"]', 'Вторая строка');
  const expandComment = '[data-rule-id="43"] .rule-comment button';
  await click(expandComment);
  assert.ok(await evaluate(() => {
    const note = document.querySelector('[data-rule-id="43"] .rule-comment');
    return note.querySelector('button').ariaExpanded === 'true' && note.innerText.includes('\nВторая строка')
      && note.scrollWidth <= note.clientWidth;
  }), 'Многострочный комментарий раскрывается в строке без горизонтальной прокрутки.');
  await click(expandComment);
  await settle(() => [...document.querySelectorAll('[data-rule-id]')].some(row =>
    row.innerText.includes('Событие') && row.innerText.includes('Приоритет 6') && row.innerText.includes('Из CSV')));
}
