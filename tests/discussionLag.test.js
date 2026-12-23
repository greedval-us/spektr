import assert from 'node:assert/strict';
import test from 'node:test';
import { discussionLag } from '../src/renderer/features/monitoring/discussionLag.ts';

test('discussion monitoring distinguishes missing samples from quiet and delayed sources', () => {
  assert.equal(discussionLag(undefined, true), 'Нет замера');
  assert.equal(discussionLag(0, false), 'Без отставания');
  assert.equal(discussionLag(0, true), 'Меньше секунды');
  assert.equal(discussionLag(58, true), '58 с');
  assert.equal(discussionLag(252, true), '4 мин 12 с');
  assert.equal(discussionLag(3661, true), '1 ч 1 мин');
  assert.equal(discussionLag(175339, true), '2 дн. 0 ч');
});
