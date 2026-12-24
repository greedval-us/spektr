import assert from 'node:assert/strict';
import test from 'node:test';
import { readingLabel } from '../src/renderer/resources/sessionHealth.ts';
import { assignmentReason } from '../src/renderer/features/sessions/assignmentReason.ts';

test('the client distinguishes recovery, stalls and waiting for a free join slot',()=>{
  assert.equal(readingLabel('recovering'),'Догрузка истории');
  assert.equal(readingLabel('stalled'),'Нет прогресса');
  assert.equal(assignmentReason('balancing'),'Выравнивание нагрузки');
  assert.equal(assignmentReason('cooldown'),'Интервал между вступлениями');
  assert.equal(assignmentReason('unknown'),'Нет данных');
});
