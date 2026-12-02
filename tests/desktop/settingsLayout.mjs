import assert from 'node:assert/strict';

// These functions execute in Chromium. A radio's label is its visible hit area.
export function changeSelect([id, value]) {
  const select = document.getElementById(id);
  if (!select?.checkVisibility() || select.disabled || ![...select.options].some(option => option.value === value)) {
    throw new Error(`Нет доступного значения ${value} для ${id}.`);
  }
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

export function visibleChoice({ name, value }) {
  const select = document.getElementById(name + '-choice');
  const visible = el => el?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  function checkHit(control) {
    control.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const rect = control.getBoundingClientRect();
    const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (!control.contains(target)) throw new Error(`Элемент ${name} перекрыт.`);
  }
  if (visible(select)) {
    if (value !== undefined) {
      if (select.disabled || ![...select.options].some(option => option.value === value)) {
        throw new Error(`Недоступный вариант ${name}: ${value}`);
      }
      checkHit(select);
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return select.value;
  }
  const radios = [...document.querySelectorAll(`input[type=radio][name="${name}"]`)]
    .filter(input => visible(input.labels[0]));
  if (value !== undefined) {
    const radio = radios.find(input => input.value === value && !input.disabled);
    if (!radio) throw new Error(`Нет видимого варианта ${name}: ${value}`);
    checkHit(radio.labels[0]);
    radio.labels[0].click();
  }
  return radios.find(input => input.checked)?.value;
}

function measureSettings() {
  const main = document.querySelector('main');
  main.scrollTop = 0;
  const issues = [];
  for (const el of [document.documentElement, document.body, main]) {
    if (el.scrollWidth > el.clientWidth) issues.push(`${el.tagName}: есть горизонтальная прокрутка`);
    if (el.scrollHeight > el.clientHeight) {
      issues.push(`${el.tagName}: высота содержимого ${el.scrollHeight}, доступно ${el.clientHeight}`);
    }
  }
  const targets = new Map([
    ['Шрифт', document.getElementById('font-family')],
    ['Размер текста', document.getElementById('font-size')],
    ['Выбрать базу', document.querySelector('button[data-database-action=open]')],
    ['Создать базу', document.querySelector('button[data-database-action=create]')],
  ]);
  const visible = el => el?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  for (const [name, values] of [['theme', ['system', 'light', 'dark']], ['palette', ['blue', 'violet', 'teal', 'amber']]]) {
    const select = document.getElementById(name + '-choice');
    if (visible(select)) {
      targets.set(name, select);
      if (values.some(value => ![...select.options].some(option => option.value === value && !option.disabled))) {
        issues.push(`${name}: отсутствует вариант выбора`);
      }
    } else {
      for (const value of values) {
        const input = document.querySelector(`input[name="${name}"][value="${value}"]`);
        targets.set(`${name}=${value}`, input?.labels[0]);
      }
    }
  }
  for (const [name, el] of targets) {
    if (!visible(el) || el.matches(':disabled')) {
      issues.push(`${name}: недоступен`);
      continue;
    }
    const rect = el.getBoundingClientRect();
    const cx = (rect.left + rect.right) / 2;
    const cy = (rect.top + rect.bottom) / 2;
    const points = [[cx, cy], [rect.left + 2, cy], [rect.right - 2, cy], [cx, rect.top + 2], [cx, rect.bottom - 2]];
    if (rect.width < 4 || rect.height < 4 || points.some(([x, y]) => !el.contains(document.elementFromPoint(x, y)))) {
      issues.push(`${name}: перекрыт или обрезан, границы ${[rect.left, rect.top, rect.right, rect.bottom].map(Math.round)}`);
    }
  }
  return issues;
}

export async function checkSettingsLayout({ evaluate, click, settle, resizeTo }, initialSize) {
  const toggle = 'button[aria-controls="app-sidebar"]';
  const sizes = [initialSize, [700, 600], [1000, 480], [360, 600]];
  const failures = [];
  const originalFamily = await evaluate(() => document.getElementById('font-family').value);
  for (const [width, height] of sizes) {
    await resizeTo(width, height);
    for (const fontSize of ['standard', 'extra-large']) {
      const family = fontSize === 'extra-large' ? 'verdana' : originalFamily;
      await evaluate(changeSelect, ['font-family', family]);
      await evaluate(changeSelect, ['font-size', fontSize]);
      await settle(([family, size]) => document.documentElement.dataset.fontFamily === family &&
        document.documentElement.dataset.fontSize === size, [family, fontSize]);
      for (const expanded of [true, false]) {
        if (!expanded) await click(toggle);
        await settle(value => document.querySelector('button[aria-controls="app-sidebar"]').ariaExpanded === String(value), expanded);
        const issues = await evaluate(measureSettings);
        if (issues.length) {
          failures.push(`${width}×${height}, ${family} ${fontSize}, меню ${expanded ? 'развёрнуто' : 'свёрнуто'}\n${issues.join('\n')}`);
        }
        if (width === 360 && fontSize === 'standard') {
          for (const [name, value] of [['theme', expanded ? 'light' : 'system'], ['palette', expanded ? 'violet' : 'blue']]) {
            await evaluate(visibleChoice, { name, value });
            await settle(([name, value]) => document.documentElement.dataset[name] === value, [name, value]);
            assert.equal(await evaluate(visibleChoice, { name }), value);
          }
        }
      }
      await click(toggle);
      await settle();
    }
  }
  await resizeTo(...initialSize);
  await evaluate(changeSelect, ['font-family', originalFamily]);
  await evaluate(changeSelect, ['font-size', 'standard']);
  await settle();
  assert.equal(failures.length, 0, failures.join('\n\n'));
}
