import assert from 'node:assert/strict';
import test from 'node:test';
import { MatchHighlighter } from '../src/renderer/features/matches/matchHighlighter.ts';
import { highlight } from '../src/renderer/features/matches/matchHighlights.ts';
import { matchPreview } from '../src/renderer/config/workspace.js';

const reasons = [{ kind: 'phrase', value: 'phrase', matchedText: '' }];
const worker = () => ({
  requests: [], postMessage(request) { this.requests.push(request); },
  terminate() { this.closed = true; },
});

test('a panel shares one lazy worker and ignores cancelled and disposed replies', () => {
  const readers = [];
  const service = new MatchHighlighter(() => {
    const reader = worker();
    readers.push(reader);
    return reader;
  });
  assert.equal(readers.length, 0);
  const results = [];
  const cancel = service.render('first', reasons, false, () => assert.fail('stale'));
  service.render('second phrase', reasons, false, result => results.push(result));
  assert.equal(readers.length, 1);
  const [reader] = readers;
  cancel();
  for (const request of reader.requests) reader.onmessage({ data: highlight(request) });
  assert.deepEqual(results.map(row => row.parts), [[{ text: 'second ', marked: false }, { text: 'phrase', marked: true }]]);
  service.render('late', reasons, true, () => assert.fail('disposed'));
  service.dispose();
  assert.ok(reader.closed);
  reader.onmessage({ data: highlight(reader.requests.at(-1)) });
});

test('a failed worker falls back to local processing only for small pending and future tasks', () => {
  const reader = worker();
  const service = new MatchHighlighter(() => reader);
  const results = [];
  const text = 'a'.repeat(512) + 'phrase';
  service.render(text, reasons, false, result => results.push(result));
  reader.onerror();
  service.render(text, reasons, true, result => results.push(result));
  assert.equal(reader.requests.length, 1);
  assert.equal(results.length, 2);
  assert.ok(results[0].truncated);
  assert.equal(results[0].parts.at(-1).marked, true);
  assert.equal(results[1].parts.map(part => part.text).join(''), text);
});

test('a failed worker leaves large previews intact without a synchronous scan', () => {
  const reader = worker();
  const service = new MatchHighlighter(() => reader);
  const body = 'x'.repeat(matchPreview.maxSyncHighlightWork + 1);
  service.render(body, reasons, false, assert.fail);
  reader.onerror();
  service.render(body, reasons, true, assert.fail);
  assert.equal(reader.requests.length, 1);
  assert.equal(reader.closed, true);
});

test('obsolete queued rows are never cloned into the worker queue', () => {
  const reader = worker();
  const service = new MatchHighlighter(() => reader);
  const active = service.render('1', reasons, false, assert.fail);
  const obsolete = service.render('2', reasons, false, assert.fail);
  const shown = [];
  service.render('3', reasons, false, result => shown.push(result.id));
  active();
  obsolete();
  assert.deepEqual(reader.requests.map(row => row.id), [1]);
  reader.onmessage({ data: highlight(reader.requests[0]) });
  assert.deepEqual(reader.requests.map(row => row.id), [1, 3]);
  reader.onmessage({ data: highlight(reader.requests[1]) });
  assert.deepEqual(shown, [3]);
  service.dispose();
});
