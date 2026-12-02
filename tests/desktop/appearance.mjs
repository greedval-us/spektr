import assert from 'node:assert/strict';
import { changeSelect, visibleChoice } from './settingsLayout.mjs';

export const savedAppearance = { fontFamily: 'georgia', fontSize: 'large', palette: 'teal' };

function currentStyles() {
  const nav = getComputedStyle(document.querySelector('#app-sidebar [aria-current=page]'));
  const heading = getComputedStyle(document.querySelector('main h1'));
  const root = document.documentElement;
  return {
    fontFamily: root.dataset.fontFamily,
    fontSize: root.dataset.fontSize,
    palette: root.dataset.palette,
    navFont: nav.fontFamily,
    headingFont: heading.fontFamily,
    headingSize: parseFloat(heading.fontSize),
    navSize: parseFloat(nav.fontSize),
    navColor: nav.color,
  };
}

export async function checkAppearance({ evaluate, settle, click, waitForPage }, restart) {
  const expected = restart ? savedAppearance : { fontFamily: 'system', fontSize: 'standard', palette: 'blue' };
  await settle(() => !!document.querySelector('#font-size'));
  const controls = await evaluate(() => ({
    fontFamily: document.querySelector('#font-family').value,
    fontSize: document.querySelector('#font-size').value,
  }));
  assert.deepEqual({ ...controls, palette: await evaluate(visibleChoice, { name: 'palette' }) }, expected);
  const current = await evaluate(currentStyles);
  for (const [key, value] of Object.entries(expected)) assert.equal(current[key], value);
  if (restart) {
    assert.match(current.headingFont, /georgia/i);
    return;
  }

  async function select(id, value) {
    await evaluate(changeSelect, [id, value]);
    await settle();
    return evaluate(currentStyles);
  }

  for (const font of ['arial', 'verdana', 'georgia']) {
    const style = await select('font-family', font);
    assert.equal(style.fontFamily, font);
    for (const family of [style.navFont, style.headingFont]) {
      assert.equal(family.split(',')[0].replaceAll('"', '').trim().toLowerCase(), font);
    }
  }
  let previousNav = 0;
  let previousHeading = 0;
  for (const size of ['small', 'standard', 'large', 'extra-large']) {
    const style = await select('font-size', size);
    assert.equal(style.fontSize, size);
    assert.ok(style.navSize > previousNav && style.headingSize > previousHeading,
      'Размер текста меняется и в навигации, и в содержимом.');
    previousNav = style.navSize;
    previousHeading = style.headingSize;
  }
  await select('font-size', savedAppearance.fontSize);
  const colors = new Set([current.navColor]);
  for (const palette of ['violet', 'amber', 'teal']) {
    await evaluate(visibleChoice, { name: 'palette', value: palette });
    await settle(value => document.documentElement.dataset.palette === value, palette);
    colors.add((await evaluate(currentStyles)).navColor);
  }
  assert.equal(colors.size, 4, 'Четыре палитры дают четыре цвета активного пункта навигации.');
  const selected = await evaluate(currentStyles);
  await click('button[aria-label="Рабочая область"]');
  await waitForPage('Рабочая область');
  assert.deepEqual(await evaluate(currentStyles), selected);
  await click('button[aria-label="Настройки"]');
  await waitForPage('Настройки');
}
