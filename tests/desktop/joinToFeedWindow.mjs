import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { safeStorage } from 'electron';
import { createSettingsStore } from '../../src/main/settings/store.js';
import { matchesText } from '../../src/renderer/resources/matches.js';
import { rulesText } from '../../src/renderer/resources/rules.js';

export function prepareFlowProfile(profile) {
  const ip = '127.0.0.1';
  const healthPort = Number(process.env.SPEKTR_FLOW_HEALTH_PORT);
  const port = Number(process.env.SPEKTR_FLOW_GRPC_PORT);
  const store = createSettingsStore(profile, safeStorage);
  store.saveServerEndpoint({ ip, port: healthPort }, { port, tls: false });
  store.saveServerCredentials({ ip, healthPort, port, tls: false, token: process.env.SPEKTR_FLOW_TOKEN });
  delete process.env.SPEKTR_FLOW_TOKEN;
}

export async function checkJoinToFeed({ click, evaluate, settle, waitForPage }) {
  const expected = JSON.parse(process.env.SPEKTR_FLOW_EXPECTED);
  await click('#app-sidebar [aria-label="Совпадения"]');
  await waitForPage('Совпадения');
  if (process.env.SPEKTR_FLOW_READY_FILE) {
    await settle(empty => [...document.querySelectorAll('.matches-page [role="status"]')].some(status =>
      status.checkVisibility() && status.textContent.trim() === empty), matchesText.empty, 20000);
    await writeFile(process.env.SPEKTR_FLOW_READY_FILE, 'ready\n', { flag: 'wx' });
  }
  // Wait for the normal page poll to discover the newly persisted message.
  await settle(() => document.querySelector('.match-table [data-match-id]')?.checkVisibility(), null, 45000);

  async function readRow() {
    await evaluate(() => document.querySelector('.match-toggle button[title="Подробнее"]')?.click());
    await settle(() => !!document.querySelector('dialog:modal .match-details .match-reason'));
    const rows = await evaluate(() => [...document.querySelectorAll('.match-table [data-match-id]')].map(row => ({
      id: row.dataset.matchId,
      text: row.querySelector('.match-body').textContent.trim(),
      highlights: [...row.querySelectorAll('.match-body mark')].map(mark => mark.textContent),
      reasons: [...document.querySelectorAll('#match-details-' + row.dataset.matchId + ' .match-reason')].map(reason => reason.innerText),
    })));
    assert.equal(rows.length, 1, 'One displayed event for the delivered message');
    const [row] = rows;
    assert.match(row.id, /^[1-9]\d*$/);
    if (expected.id != null) assert.equal(row.id, String(expected.id));
    assert.equal(row.text, expected.text);
    assert.ok(row.highlights.includes(expected.matchedText), 'Actual matched text is highlighted');
    assert.equal(row.reasons.length, 2);
    for (const label of [rulesText.phrase, rulesText.sender]) {
      assert.ok(row.reasons.some(reason => reason.startsWith(label + ' · ')), label);
    }
    await click('dialog:modal .dialog-dismiss');
    return row.id;
  }

  const id = await readRow();
  await settle(() => document.querySelector('.matches-page .queue-refresh')?.disabled === false);
  await evaluate(() => new Promise((resolve, reject) => {
    const button = document.querySelector('.matches-page .queue-refresh');
    let loading = false;
    const observer = new MutationObserver(() => {
      if (button.disabled) loading = true;
      else if (loading) {
        clearTimeout(deadline);
        observer.disconnect();
        resolve();
      }
    });
    const deadline = setTimeout(() => {
      observer.disconnect();
      reject(new Error('The feed refresh did not complete.'));
    }, 12000);
    observer.observe(button, { attributes: true, attributeFilter: ['disabled'] });
    button.click();
  }));
  assert.equal(await evaluate(() => document.querySelector('.matches-page [role="alert"]')?.textContent ?? ''), '');
  assert.equal(await readRow(), id, 'The same single event remains after a completed refresh');
  console.log('SPEKTR_FLOW_MATCH_ID=' + id);
}
