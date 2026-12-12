import assert from 'node:assert/strict';
import test from 'node:test';
import { observeVisibleMatches } from '../src/renderer/features/matches/observeVisibleMatches.ts';

test('only intersecting unread rows in a visible, focused and mounted panel are submitted', t => {
  const rows = ['41', '42', '43', '44'].map(matchId => ({ dataset: { matchId } }));
  const items = rows.map(row => ({ id: row.dataset.matchId, viewed: row.dataset.matchId === '43' }));
  const body = { querySelectorAll: () => rows };
  const observers = [];
  const batches = [];
  let focused = false;
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => focused });
  globalThis.IntersectionObserver = class {
    rows = [];
    constructor(callback) { this.notify = entries => callback(entries, this); observers.push(this); }
    observe(row) { this.rows.push(row); }
    disconnect() { this.rows = []; }
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IntersectionObserver;
  });
  const stop = observeVisibleMatches(body, items, ids => batches.push(ids));
  assert.equal(observers.length, 0);
  focused = true;
  window.dispatchEvent(new Event('focus'));
  const [initial] = observers;
  assert.deepEqual(initial.rows, [rows[0], rows[1], rows[3]]);
  const entry = (target, height) => ({ target, isIntersecting: height >= 0,
    intersectionRect: { height: Math.max(height, 0), width: 180 }, boundingClientRect: { height: 2000 } });
  initial.notify([entry(rows[0], 20), entry(rows[1], -1), entry(rows[3], 0)]);
  assert.deepEqual(batches, [['41']]);
  focused = false;
  window.dispatchEvent(new Event('blur'));
  initial.notify([entry(rows[1], 10)]);
  focused = true;
  window.dispatchEvent(new Event('focus'));
  const refocused = observers.at(-1);
  initial.notify([entry(rows[1], 10)]);
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  refocused.notify([entry(rows[1], 10)]);
  document.visibilityState = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  const current = observers.at(-1);
  current.notify([entry(rows[0], 10), entry(rows[1], 50)]);
  stop();
  current.notify([entry(rows[3], 10)]);
  window.dispatchEvent(new Event('focus'));
  assert.equal(observers.length, 3);
  assert.deepEqual(batches, [['41'], ['41', '42']]);
});
