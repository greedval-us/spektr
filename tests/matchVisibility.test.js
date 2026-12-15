import assert from 'node:assert/strict';
import test from 'node:test';
import { observeVisibleMatches } from '../src/renderer/features/matches/observeVisibleMatches.ts';

test('only intersecting unread rows in a visible, focused and mounted panel are submitted', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const rows = ['41', '42', '43', '44'].map(matchId => ({ dataset: { matchId },
    getBoundingClientRect: () => ({ top: 0, bottom: 2000, left: 0, right: 180, height: 2000 }) }));
  const items = rows.map(row => ({ id: row.dataset.matchId, viewed: row.dataset.matchId === '43' }));
  const pane = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ top: 0, bottom: 500, left: 0, right: 300 }),
  });
  const body = { querySelectorAll: () => rows, closest: () => pane };
  const observers = [];
  const batches = [];
  let focused = false;
  globalThis.window = Object.assign(new EventTarget(), { innerHeight: 600, innerWidth: 800 });
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible', hasFocus: () => focused });
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  globalThis.IntersectionObserver = class {
    rows = [];
    constructor(callback) { this.notify = entries => callback(entries, this); observers.push(this); }
    observe(row) { this.rows.push(row); }
    unobserve(row) { this.rows = this.rows.filter(item => item !== row); }
    disconnect() { this.rows = []; }
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IntersectionObserver;
    delete globalThis.ResizeObserver;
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
  t.mock.timers.tick(600);
  assert.deepEqual(batches, []);
  initial.notify([entry(rows[0], 60), entry(rows[1], 80)]);
  t.mock.timers.tick(599);
  initial.notify([entry(rows[1], 0)]);
  assert.deepEqual(batches, []);
  t.mock.timers.tick(1);
  assert.deepEqual(batches, [['41']]);
  initial.notify([entry(rows[1], 80)]);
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
  current.notify([entry(rows[0], 60), entry(rows[1], 50)]);
  t.mock.timers.tick(600);
  // 39px and 41px of a 400px row lie between the same two percentage thresholds.
  let visible = 39;
  rows[3].getBoundingClientRect = () => ({ top: 500 - visible, bottom: 900 - visible, left: 0, right: 180, height: 400 });
  current.notify([{ ...entry(rows[3], visible), boundingClientRect: { height: 400 } }]);
  visible = 41;
  pane.dispatchEvent(new Event('scroll'));
  t.mock.timers.tick(599);
  visible = 39;
  t.mock.timers.tick(1);
  assert.deepEqual(batches, [['41'], ['41', '42']]);
  visible = 41;
  pane.dispatchEvent(new Event('scroll'));
  t.mock.timers.tick(600);
  assert.deepEqual(batches.at(-1), ['44']);
  current.notify([entry(rows[3], 90)]);
  stop();
  t.mock.timers.tick(600);
  current.notify([entry(rows[3], 10)]);
  window.dispatchEvent(new Event('focus'));
  assert.equal(observers.length, 3);
  assert.deepEqual(batches, [['41'], ['41', '42'], ['44']]);
});
