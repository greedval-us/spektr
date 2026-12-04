import assert from 'node:assert/strict';
import { nativeImage } from 'electron';

const regionName = 'Офлайн-карта Москвы';
const searchMiss = 'Город не найден';
const providerNames = ['OpenFreeMap', 'OpenMapTiles', 'OpenStreetMap', 'Mapzen', 'GeoNames'];

function measureMap(messageText) {
  const map = document.querySelector('.map-canvas').getBoundingClientRect();
  const message = [...document.querySelectorAll('.workspace-page [role=status]')]
    .find(status => status.textContent.includes(messageText));
  const box = message?.getBoundingClientRect();
  const overflow = [document.documentElement, document.body, document.querySelector('main')]
    .map(el => [el.tagName, el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight])
    .filter(([, width, height]) => width > 0 || height > 0);
  return {
    bounds: [map.left, map.top, map.width, map.height],
    messageVisible: !!box && message.checkVisibility() && box.width > 0 && box.height > 0 &&
      box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
    overflow,
  };
}

export function installMapFixture(connected) {
  let requests = 0;
  const pixels = Buffer.alloc(256 * 256 * 4);
  for (let byte = 0; byte < pixels.length; byte += 4) {
    pixels[byte + 2] = 129;
    pixels[byte + 3] = 255;
  }
  const heightTile = nativeImage.createFromBitmap(pixels, { width: 256, height: 256 }).toPNG();
  globalThis.fetch = async url => {
    requests += 1;
    if (!connected) throw new Error('Интернет отключён в тестовом профиле.');
    switch (new URL(url).hostname) {
      case 'tiles.openfreemap.org': return new Response(null, { status: 204 });
      case 's3.amazonaws.com': return new Response(heightTile, { headers: { 'Content-Type': 'image/png' } });
      default: throw new Error('Неожиданный источник карты.');
    }
  };
  return () => requests;
}

export async function checkMap({ evaluate, click, settle, waitForPage, resizeTo }, launch, requests) {
  await click('button[aria-label="Рабочая область"]');
  await waitForPage('Рабочая область');
  await settle(() => document.querySelector('.map-canvas')?.dataset.mapTiles === 'true');

  async function submitSearch(query) {
    await evaluate(value => {
      const input = document.querySelector('#map-search');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, query);
    await click('.map-search button[type=submit]');
  }

  async function openMoscow() {
    await submitSearch('Москва');
    await settle(() => !!document.querySelector('.map-results .map-result'));
    assert.match(await evaluate(() => document.querySelector('.map-results .map-result').textContent), /Москва/);
    await click('.map-results .map-result');
    await settle(() => document.querySelector('.map-search-pin') && !document.querySelector('.map-results'));
  }

  if (launch === 'initial') {
    assert.ok(requests(), 'Онлайн-карта запросила фрагменты.');
    const initialSize = await evaluate(() => [innerWidth, innerHeight]);
    for (const size of [initialSize, [360, 280]]) {
      await resizeTo(...size);
      const before = await evaluate(measureMap, searchMiss);
      await submitSearch('Несуществующий город Спектра');
      await settle(text => [...document.querySelectorAll('.workspace-page [role=status]')]
        .some(status => status.textContent.includes(text)), searchMiss);
      const after = await evaluate(measureMap, searchMiss);
      const dimensions = size.join('×');
      assert.deepEqual(after.bounds, before.bounds, `Сообщение не сдвигает и не уменьшает карту (${dimensions}).`);
      assert.ok(after.messageVisible, `Сообщение о неудачном поиске целиком видно (${dimensions}).`);
      assert.deepEqual(after.overflow, [], `Рабочая область не прокручивается после неудачного поиска (${dimensions}).`);
      await openMoscow();
      assert.equal((await evaluate(measureMap, searchMiss)).messageVisible, false);
    }
    await resizeTo(...initialSize);

    const workspaceText = () => evaluate(() => document.querySelector('.workspace-page').innerText);
    const creditsVisible = text => providerNames.filter(provider => text.includes(provider));
    assert.equal(await evaluate(() => !!document.querySelector('.map-footer, .map-coordinates')), false);
    await settle(() => !document.querySelector('.workspace-page').innerText.includes('OpenFreeMap'));
    assert.deepEqual(creditsVisible(await workspaceText()), []);
    await click('.map-credits-toggle');
    await settle(() => document.querySelector('.workspace-page').innerText.includes('OpenFreeMap'));
    assert.deepEqual(creditsVisible(await workspaceText()), providerNames);
    await click('.map-credits-toggle');
    await settle();
    assert.deepEqual(creditsVisible(await workspaceText()), []);

    await submitSearch('55.7545, 37.6200');
    await settle(() => !!document.querySelector('.map-search-pin'));

    await click('details:has(.map-offline) summary');
    await evaluate(value => {
      const input = document.querySelector('.map-download input');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, regionName);
    await click('.map-download button[type=submit]');
  }
  await settle(name => document.querySelector('.map-source select').selectedOptions[0].textContent === name &&
    document.querySelector('.map-canvas').dataset.mapTiles === 'true', regionName);

  if (launch === 'initial') {
    const [west, south, east, north] = await evaluate(async name =>
      (await window.spektrMap.list()).find(region => region.name === name).bounds, regionName);
    assert.ok(Math.abs((west + east) / 2 - 37.6200) < 0.00001 && Math.abs((south + north) / 2 - 55.7545) < 0.00001,
      'Сохранённый участок центрирован на введённых координатах.');
  }
  await openMoscow();
  await click('details:has(.map-layer) summary');
  await click('.map-layer:nth-child(4) input');
  assert.equal(await evaluate(() => document.querySelector('.map-layer:nth-child(4) input').checked), false);
  await click('.map-layer-terrain input');
  await settle(() => document.querySelector('.map-elevation')?.textContent.includes('256 м'));
  await click('.map-layer-terrain input');
  await settle(() => !document.querySelector('.map-elevation'));
  if (launch === 'restart') assert.equal(requests(), 0, 'Сохранённая карта и поиск работают без сети.');
  await click('button[aria-label="Настройки"]');
  await waitForPage('Настройки');
}
