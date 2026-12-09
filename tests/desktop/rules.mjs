import assert from 'node:assert/strict';

export async function checkRules({ click: clickControl, evaluate, settle, waitForPage }) {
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
  await shows('#rules-new');
  await click('#rules-tab-collections');
  await click('#collection-new');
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
  await fill('#rule-comment', 'Из расписания');
  await fill('#rule-collection', '1');
  await click('#rule-submit');
  await shows(phrase, 'время встречи');
  await click(phrase + ' [data-rule-edit]');
  assert.equal(await value('#rule-priority'), '4');
  assert.equal(await value('#rule-comment'), 'Из расписания');
  assert.equal(await value('#rule-collection'), '1');
  await fill('#rule-value', 'начало встречи');
  await fill('#rule-priority', '7');
  await fill('#rule-comment', 'Расписание изменилось');
  await click('#rule-submit');
  await shows(phrase, 'начало встречи');
  await click('#rules-new');
  await fill('#rule-kind', 'sender');
  await fill('#rule-value', '1234567890');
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
}
