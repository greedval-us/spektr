import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { app } from 'electron';
import { mock } from 'node:test';
import { checkAppearance, savedAppearance } from './appearance.mjs';
import { checkSettingsLayout, visibleChoice } from './settingsLayout.mjs';
import { checkServer } from './server.mjs';
import { checkTelegram } from './telegram.mjs';
import { checkRememberedConnection } from './remembered.mjs';
import { checkRules } from './rules.mjs';
import { checkMatches } from './matches.mjs';
import { checkJoinToFeed, prepareFlowProfile } from './joinToFeedWindow.mjs';

// Keep fixture sizes in CSS pixels regardless of the Windows display scale.
app.commandLine.appendSwitch('force-device-scale-factor', '1');
const profile = app.commandLine.getSwitchValue('user-data-dir');
assert.ok(profile, 'Запустите проверку с временным профилем.');
app.setPath('userData', profile);
app.setAppPath(fileURLToPath(new URL('../../', import.meta.url)));
const launch = app.commandLine.getSwitchValue('test-launch');
const navigationPages = ['Сессии Telegram', 'Мониторинг', 'Группы и каналы', 'Слова и ID', 'Совпадения', 'Настройки'];

let startup = false;
mock.method(app, 'getLoginItemSettings', () => ({ openAtLogin: startup, executableWillLaunchAtLogin: startup }));
mock.method(app, 'setLoginItemSettings', options => {
  assert.equal(options.args.at(-1), '--start-in-tray');
  startup = options.openAtLogin;
});

async function checkWindow(window) {
  const { webContents } = window;
  // A minimized test window can report 0×0 even after the renderer has resized.
  if (process.platform === 'win32') {
    window.setMinimizable(false);
    if (window.isMinimized()) window.restore();
  }
  webContents.setBackgroundThrottling(false);
  webContents.debugger.attach('1.3');
  await webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
  const setMotion = value => webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value }],
  });
  await setMotion('no-preference');
  const evaluate = (fn, arg = null) =>
    webContents.executeJavaScript(`(${fn.toString()})(${JSON.stringify(arg)})`);
  // Vue can schedule an enter transition on the frame after its DOM update.
  const settle = (predicate = () => true, arg = null, timeoutMs = 5000) => webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const ready = (${predicate.toString()});
      let frame, idleFrames = 0;
      const timeout = setTimeout(() => {
        cancelAnimationFrame(frame);
        reject(new Error('Интерфейс не достиг ожидаемого состояния: ' + ready));
      }, ${timeoutMs});
      function sample() {
        const active = document.getAnimations().some(animation =>
          (animation.pending || animation.playState === 'running') &&
          animation.effect?.getComputedTiming().endTime < Infinity);
        idleFrames = !active && ready(${JSON.stringify(arg)}) ? idleFrames + 1 : 0;
        if (idleFrames < 2) frame = requestAnimationFrame(sample);
        else { clearTimeout(timeout); resolve(); }
      }
      frame = requestAnimationFrame(sample);
    })
  `);
  const waitForPage = page => settle(expected => {
    const titles = document.querySelectorAll('main h1');
    return titles.length === 1 && titles[0].textContent.trim() === expected;
  }, page);
  const click = selector => evaluate(selector => {
    const control = document.querySelector(selector);
    if (!control || control.disabled) throw new Error(`Недоступный элемент: ${selector}`);
    control.click();
  }, selector);

  async function checkTheme(expected) {
    await settle(theme => document.documentElement.dataset.theme === theme, expected);
    assert.equal(await evaluate(visibleChoice, { name: 'theme' }), expected);
  }

  const toggle = 'button[aria-controls="app-sidebar"]';
  async function checkSidebar(expanded) {
    await settle();
    const state = await evaluate(selector => {
      const buttons = document.querySelectorAll(selector);
      if (buttons.length !== 1) throw new Error('Ожидалась одна кнопка управления боковым меню.');
      const [button] = buttons;
      const rect = button.getBoundingClientRect();
      const panel = document.querySelector('#app-sidebar');
      const panelRect = panel.getBoundingClientRect();
      const main = document.querySelector('main');
      const mainRect = main.getBoundingClientRect();
      const headerRect = button.closest('header').getBoundingClientRect();
      const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      const items = [...panel.querySelectorAll('.nav-items button')].map(item => {
        const name = item.getAttribute('aria-label');
        const icon = item.querySelector('svg');
        const iconBox = icon?.getBoundingClientRect();
        const label = [...item.querySelectorAll('span')].find(span => span.textContent.trim() === name && !span.querySelector('svg'));
        const center = iconBox && document.elementFromPoint(iconBox.x + iconBox.width / 2, iconBox.y + iconBox.height / 2);
        const style = getComputedStyle(item);
        return {
          name, title: item.title, current: item.getAttribute('aria-current') === 'page',
          labelVisible: !!label && label.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
            label.getBoundingClientRect().width > 1,
          iconClickable: !!iconBox && iconBox.width > 0 && iconBox.height > 0 && item.contains(center) && !item.disabled,
          appearance: [style.color, style.backgroundColor, style.boxShadow],
        };
      });
      return {
        expanded: button.getAttribute('aria-expanded'),
        usable: !button.disabled && button.contains(target),
        columnWidth: mainRect.left,
        panelInert: !!panel.closest('[inert]'),
        panelHidden: !!panel.closest('[aria-hidden=true]'),
        separateColumn: panelRect.width > 0 && mainRect.width > 0 && panelRect.right <= mainRect.left + 1,
        titleHeight: headerRect.height,
        headerAboveSidebar: headerRect.right <= mainRect.left + 1 && Math.abs(headerRect.top - mainRect.top) <= 1,
        heading: main.querySelector('h1')?.textContent.trim(),
        windowWidth: innerWidth, items,
        pageInert: main.inert,
        text: button.innerText.trim(),
        name: button.getAttribute('aria-label')?.trim(),
        title: button.title.trim(),
        width: rect.width,
        height: rect.height,
      };
    }, toggle);
    assert.equal(state.expanded, String(expanded));
    assert.equal(state.panelInert, false, 'Компактная панель должна оставаться интерактивной.');
    assert.equal(state.panelHidden, false, 'Обе формы навигации доступны для чтения с экрана.');
    if (!expanded) assert.equal(state.columnWidth, state.windowWidth <= 520 ? 42 : 52, 'Ширина панели с иконками.');
    assert.equal(state.pageInert, false, 'Содержимое остаётся доступным при открытом боковом меню.');
    assert.ok(state.separateColumn, 'Меню занимает отдельную колонку рядом со страницей.');
    assert.deepEqual(state.items.map(item => item.name), navigationPages);
    for (const item of state.items) {
      assert.equal(item.current, item.name === state.heading);
      assert.equal(item.labelVisible, expanded, `Видимость подписи «${item.name}».`);
      assert.ok(item.iconClickable, `Иконка «${item.name}» должна принимать нажатие.`);
      if (!expanded) assert.equal(item.title, item.name);
    }
    const current = state.items.find(item => item.current);
    for (const item of state.items.filter(item => !item.current)) {
      assert.notDeepEqual(current.appearance, item.appearance, 'Активный пункт визуально выделяется.');
    }
    assert.ok(state.usable, 'Центр кнопки меню доступен для клика.');
    assert.equal(state.text, '', 'На кнопке меню видна только иконка.');
    assert.ok(state.name && state.title, 'Кнопке меню нужны доступное имя и подсказка.');
    assert.deepEqual([state.width, state.height], [28, 28], 'Размер кнопки меню одинаков при любой ширине окна.');
    assert.equal(state.titleHeight, 32, 'Высота верхней панели меню.');
    assert.ok(state.headerAboveSidebar, 'Верхняя панель меню не занимает пространство над страницей.');
  }

  async function resizeTo(width, height) {
    // Windows can report a 0×0 client area until the resize reaches the renderer.
    if (window.isMinimized()) window.restore();
    window.setContentSize(width, height);
    await settle(([w, h]) => Math.abs(window.innerWidth - w) <= 2 && Math.abs(window.innerHeight - h) <= 2, [width, height]);
    const [actualWidth, actualHeight] = window.getContentSize();
    if (Math.abs(actualWidth - width) > 2 || Math.abs(actualHeight - height) > 2) {
      throw Error(`Requested ${width}×${height}, received ${actualWidth}×${actualHeight}`);
    }
  }

  assert.equal(window.getTitle(), 'Spektr');
  const page = await evaluate(() => ({
    title: document.title, language: document.documentElement.lang, node: typeof window.require,
  }));
  assert.deepEqual(page, { title: 'Spektr', language: 'ru', node: 'undefined' });
  await waitForPage('Сессии Telegram');
  assert.equal(await evaluate(() => 'spektrDatabase' in window), false);

  const pressEscape = () => {
    webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
  };
  const ui = { evaluate, click, settle, waitForPage, resizeTo, press, pressEscape };
  if (launch === 'telegram') return checkTelegram(ui);
  if (launch === 'matches') return checkMatches(ui, window);
  if (launch === 'join-to-feed') return checkJoinToFeed(ui);
  if (launch.startsWith('remember-')) {
    await checkRememberedConnection(ui, launch);
    if (launch === 'remember-connect' && !process.env.SPEKTR_TEST_CONVERSATION) await checkRules(ui);
    return;
  }
  if (launch === 'initial') {
    webContents.sendInputEvent({ type: 'keyDown', keyCode: 'K', modifiers: ['control'] });
    webContents.sendInputEvent({ type: 'keyUp', keyCode: 'K', modifiers: ['control'] });
    await settle(() => document.activeElement.matches('.quick-dialog input'));
    await evaluate(() => {
      const input = document.activeElement;
      input.value = 'сервер настройки';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle(() => document.querySelectorAll('#destinations [role=option]').length === 1);
    webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
    webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
    await settle(() => !document.querySelector('dialog:modal') && document.querySelector('#settings-tab-server')?.ariaSelected === 'true');
    await evaluate(() => document.querySelector('.quick-trigger').focus());
    await click('.quick-trigger');
    await settle(() => document.activeElement.matches('.quick-dialog input'));
    pressEscape();
    await settle(() => !document.querySelector('dialog:modal') && document.activeElement.matches('.quick-trigger'));
  }
  await click('button[aria-label="Настройки"]');
  await waitForPage('Настройки');
  await click('#settings-tab-general');
  assert.equal(await evaluate(() => document.querySelectorAll('#database-title, [data-database-action]').length), 0);
  if (launch === 'restart') {
    await checkTheme('dark');
    await checkSidebar(false);
    await checkAppearance(ui, true);
    await checkServer(ui, launch);
    return;
  }

  if (process.platform === 'win32') {
    await click('#settings-tab-startup');
    await settle(() => document.querySelector('#windows-startup')?.disabled === false);
    for (const enabled of [true, false]) {
      await click('#windows-startup');
      await settle(value => document.querySelector('#windows-startup')?.checked === value &&
        !document.querySelector('#windows-startup').disabled, enabled);
      assert.equal(startup, enabled);
    }
    await click('#settings-tab-general');
  }
  await checkTheme('system');
  const desktopSize = window.getContentSize();
  await checkSettingsLayout(ui, desktopSize);
  await click('#settings-tab-startup');
  await click('#check-update');
  await settle(() => document.querySelector('[aria-labelledby="updates-title"] [role="status"]')
    ?.textContent.includes('в сборке для Windows'));
  await click('#settings-tab-general');
  await checkServer(ui, launch);
  await click(toggle);
  await checkSidebar(false);
  await click(toggle);
  await checkSidebar(true);
  const initialColumn = await evaluate(() => document.querySelector('main').getBoundingClientRect().left);
  const reversed = await evaluate(async selector => {
    const button = document.querySelector(selector);
    const main = document.querySelector('main');
    const panel = document.querySelector('#app-sidebar');
    const full = main.getBoundingClientRect().left;
    const start = button.getBoundingClientRect();
    const clickX = start.x + start.width / 2;
    const clickY = start.y + start.height / 2;
    button.click();
    await Promise.resolve();
    const interactive = !panel.closest('[inert], [aria-hidden=true]');
    const halfway = await new Promise(resolve => {
      let frame;
      const timeout = setTimeout(() => { cancelAnimationFrame(frame); resolve(false); }, 3000);
      function sample() {
        const width = main.getBoundingClientRect().left;
        if (width > 52 && width <= full * 0.75) {
          clearTimeout(timeout);
          const target = document.elementFromPoint(clickX, clickY);
          if (button.contains(target)) button.click();
          resolve(button.contains(target));
        } else {
          frame = requestAnimationFrame(sample);
        }
      }
      frame = requestAnimationFrame(sample);
    });
    return { interactive, halfway };
  }, toggle);
  assert.deepEqual(reversed, { interactive: true, halfway: true });
  await checkSidebar(true);
  assert.equal(await evaluate(() => document.querySelector('main').getBoundingClientRect().left), initialColumn);
  for (const theme of ['light', 'system', 'dark']) {
    await evaluate(visibleChoice, { name: 'theme', value: theme });
    await checkTheme(theme);
  }

  for (const [width, height] of [desktopSize, [700, 600], [360, 600]]) {
    await resizeTo(width, height);
    if (width === 360) {
      await checkSidebar(false);
      await click(toggle);
    }
    await checkSidebar(true);
    for (const page of navigationPages) {
      await click(`button[aria-label="${page}"]`);
      await waitForPage(page);
      await checkSidebar(true);
    }
  }
  const pageWidth = () => evaluate(() => document.querySelector('main').getBoundingClientRect().width);
  const widthWithMenu = await pageWidth();
  for (const expanded of [false, true, false]) {
    await click(toggle);
    await checkSidebar(expanded);
    if (expanded) assert.equal(await pageWidth(), widthWithMenu);
    else assert.ok(await pageWidth() > widthWithMenu, 'Компактное меню освобождает место для страницы.');
  }
  async function press(key, windowsVirtualKeyCode) {
    for (const type of ['keyDown', 'keyUp']) {
      await webContents.debugger.sendCommand('Input.dispatchKeyEvent', {
        type, key, code: key, windowsVirtualKeyCode,
        ...(key === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}),
      });
    }
  }
  await evaluate(selector => document.querySelector(selector).focus(), toggle);
  await press('Tab', 9);
  assert.equal(await evaluate(() => document.activeElement.getAttribute('aria-label')), 'Быстрый переход');
  await press('Tab', 9);
  assert.equal(await evaluate(() => document.activeElement.getAttribute('aria-label')), 'Сессии Telegram');
  await press('Enter', 13);
  await waitForPage('Сессии Telegram');
  await checkSidebar(false);
  await evaluate(() => document.querySelector('#app-sidebar [aria-current="page"]').focus());
  await press('Tab', 9);
  assert.equal(await evaluate(() => document.activeElement.getAttribute('aria-label')), 'Мониторинг');
  await press('Tab', 9);
  assert.equal(await evaluate(() => document.activeElement.getAttribute('aria-label')), 'Группы и каналы');
  await press('Enter', 13);
  await waitForPage('Группы и каналы');
  await checkSidebar(false);
  const settingsIcon = await evaluate(() => {
    const rect = document.querySelector('#app-sidebar [aria-label="Настройки"] svg').getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  for (const type of ['mousePressed', 'mouseReleased']) {
    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type, ...settingsIcon, button: 'left', clickCount: 1,
    });
  }
  await waitForPage('Настройки');
  await checkSidebar(false);
  await resizeTo(...desktopSize);
  await checkSidebar(true);
  await click(toggle);
  await checkSidebar(false);
  await setMotion('reduce');
  await settle(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  async function checkReducedMotion(action) {
    await action();
    const animated = await evaluate(async () => {
      for (let frame = 0; frame < 4; frame++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        const animation = document.getAnimations().find(a => a.effect?.getComputedTiming().activeDuration > 16);
        if (animation) return animation.transitionProperty || animation.animationName || 'animation';
      }
      return null;
    });
    assert.equal(animated, null, 'Уменьшенное движение отключает длительные переходы.');
  }
  await checkReducedMotion(() => click(toggle));
  await checkSidebar(true);
  for (const page of navigationPages) {
    await checkReducedMotion(() => click(`button[aria-label="${page}"]`));
    await waitForPage(page);
  }
  for (const theme of ['light', 'dark']) {
    await checkReducedMotion(() => evaluate(visibleChoice, { name: 'theme', value: theme }));
    await checkTheme(theme);
  }
  await checkAppearance(ui, false);
  await click(toggle);
  await checkSidebar(false);
  // Wait for the last asynchronous save before closing the first process.
  const saved = await evaluate(() => window.spektrSettings.read());
  for (const [key, value] of Object.entries({ theme: 'dark', hidden: true, ...savedAppearance })) {
    assert.equal(saved[key], value);
  }
}

app.once('browser-window-created', (_event, window) => {
  window.webContents.once('did-finish-load', async () => {
    let passed = false;
    try {
      if (launch === 'restart') {
        await new Promise(resolve => setTimeout(resolve, 300));
        assert.equal(window.isVisible(), false);
        app.emit('second-instance', {}, ['Spektr.exe']);
        for (let i = 0; i < 50 && !window.isVisible(); i++) await new Promise(resolve => setTimeout(resolve, 40));
        assert.equal(window.isVisible(), true);
      }
      await checkWindow(window);
      passed = true;
      console.log('SPEKTR_WINDOW_READY');
    } catch (error) {
      console.error(error);
    } finally {
      if (passed) app.quit();
      else app.exit(1);
    }
  });
});
if (launch === 'join-to-feed') {
  // Register before the normal main process opens its settings and restores its connection.
  app.whenReady().then(() => prepareFlowProfile(profile)).catch(error => { console.error(error); app.exit(1); });
}
await import('../../src/main/index.js');
