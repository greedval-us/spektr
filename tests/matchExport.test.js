import assert from 'node:assert/strict';
import test from 'node:test';
import { readSheet } from 'read-excel-file/universal-single-thread';
import { exportFile } from '../src/renderer/features/matches/exportMatches.ts';

test('Excel preserves exact IDs and literal formulas, CSV protects formula-like text', async () => {
  const row = { id: '9007199254740993', account: 'one', chatTitle: 'News', sender: 'reader',
    sentAt: '2026-10-11', text: '=1+1', priority: 2, postUrl: '', reasons: [{ value: 'x' }] };
  const workbook = exportFile([row], 'xlsx');
  const rows = await readSheet(await workbook.arrayBuffer());
  assert.equal(rows[1][0], row.id);
  assert.equal(rows[1][5], row.text);
  assert.ok((await exportFile([row], 'csv').text()).includes("'=1+1"));
});
