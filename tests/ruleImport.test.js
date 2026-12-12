import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import grpc from '@grpc/grpc-js';
import { rpcError } from '../src/main/grpc/errors.js';
import { createCatalogActions } from '../src/main/grpc/rule-catalog.js';
import { parseRuleFile } from '../src/renderer/features/rules/parseRuleFile.js';
import { parseRuleRows } from '../src/renderer/features/rules/ruleImportRows.ts';
import { ruleLimits } from '../src/shared/config/ruleCatalog.js';
import { ruleWorkbook } from './ruleWorkbook.js';

const csv = content => new File([content], 'rules.csv');

test('column errors retain the source row, and two rules in one row count separately toward the limit', () => {
  assert.throws(() => parseRuleRows([['phrase', 'extra'], [], ['test', 'unexpected']]), /Строка 3.*заголов/);
  assert.throws(() => parseRuleRows([['sender', 'ID'], [null, true]]), /Строка 2.*ячейки/);
  assert.throws(() => parseRuleRows([['word', 'priority'], ['', 0]]), /Строка 2.*слово/);
  const rows = [['word', 'ID'], ...Array(ruleLimits.maxImportEntries).fill(['one'])];
  assert.equal(parseRuleRows(rows).length, ruleLimits.maxImportEntries);
  rows[1] = ['two', '42'];
  assert.throws(() => parseRuleRows(rows), /максимум/);
});

test('both downloadable templates import the same examples with their priorities and comments', async () => {
  for (const extension of ['xlsx', 'csv']) {
    const name = 'rule-import.' + extension;
    const bytes = await readFile(new URL('../src/renderer/assets/templates/' + name, import.meta.url));
    const rows = await parseRuleFile(new File([bytes], name));
    assert.deepEqual(rows, [
      { row: 2, kind: 'phrase', value: 'расписание', priority: 2, comment: 'Новости расписания' },
      { row: 3, kind: 'sender', value: '123456789', priority: 1, comment: 'Ведущий встречи' },
      { row: 4, kind: 'phrase', value: 'начало встречи', priority: 0, comment: 'Напоминание' },
      { row: 4, kind: 'sender', value: '987654321', priority: 0, comment: 'Напоминание' },
    ]);
  }
});

test('reads Excel cells, preserving long text IDs, and identifies rounded numeric IDs', async () => {
  const excel = id => new File([ruleWorkbook(id)], 'правила.XLSX');
  const rows = await parseRuleFile(excel());
  assert.deepEqual(rows.map(({ row, kind, value }) => [row, kind, value]), [
    [2, 'phrase', 'совещание'], [2, 'sender', '9007199254740993'], [4, 'sender', '42'],
  ]);
  await assert.rejects(parseRuleFile(excel('9007199254740993')), /Строка 4.*текстовый формат/);
});

test('reads Russian Excel CSV with both rule types, blank rows and quoted metadata', async () => {
  const file = csv('\uFEFFСлово;ID;Приоритет;Комментарий\r\n\r\n"связь; встреча";9223372036854775807;3;"ответ ""да""\nзавтра"');
  assert.deepEqual(await parseRuleFile(file), ['phrase', 'sender'].map((kind, index) => ({
    row: 3, kind, value: ['связь; встреча', '9223372036854775807'][index], priority: 3, comment: 'ответ "да"\nзавтра',
  })));
});

test('supports a single column, reordered columns and precise IDs', async () => {
  const [phrase] = await parseRuleFile(csv('Слово\n12345'));
  assert.deepEqual(phrase, { row: 2, kind: 'phrase', value: '12345', priority: 0, comment: '' });
  const [sender] = await parseRuleFile(csv('comment,id\n"one,two",9007199254740993'));
  assert.equal(sender.value, '9007199254740993');
  assert.equal(sender.comment, 'one,two');
});

test('rejects unusable files and identifies the invalid table row before saving', async () => {
  for (const value of ['0', '-1', '1E+10', '9223372036854775808']) {
    await assert.rejects(parseRuleFile(csv('ID\n42\n' + value)), /Строка 3.*ID/);
  }
  await assert.rejects(parseRuleFile(csv('Слово;Приоритет\nтема;-1')), /Строка 2.*приоритет/i);
  await assert.rejects(parseRuleFile(csv('ID;ID\n1;2')), /заголов/i);
  await assert.rejects(parseRuleFile(csv('ID\n\n')), /нет записей/i);
  await assert.rejects(parseRuleFile(csv('ID\n"42')), /CSV/);
  await assert.rejects(parseRuleFile(new File(['invalid'], 'list.xlsx')), /Excel/);
});

test('manual save and batch import enforce the signed bigint range for sender IDs before RPC', async () => {
  const sent = [];
  const api = createCatalogActions({ activeChannel: () => ({}), async unary(method, payload) {
    if (method === 'saveRule') sent.push(payload.value);
    else sent.push(...payload.rules.map(rule => rule.value));
    return { added: 1, duplicates: 0, failedRow: 0, errorCode: '' };
  } });
  const sender = value => ({ kind: 'sender', value, priority: 0 });
  const max = '9223372036854775807';
  await api.saveRule(sender(max));
  assert.equal((await api.importRules({ rules: [sender(max)] })).added, 1);
  for (const invalid of ['0', '01', '-1', '1e6', '9223372036854775808']) {
    assert.throws(() => api.saveRule(sender(invalid)));
    await assert.rejects(api.importRules({ rules: [sender(max), sender(invalid)] }));
  }
  assert.deepEqual(sent, [max, max]);
});

test('an older server gets a single batch probe before row-by-row creation on the original channel', async () => {
  const channel = {};
  let probes = 0;
  const seen = [];
  const api = createCatalogActions({ activeChannel: () => channel, async unary(method, payload, current) {
    assert.equal(current, channel);
    if (method === 'importRules') {
      probes++;
      throw rpcError(grpc.status.UNIMPLEMENTED);
    }
    assert.equal(method, 'saveRule');
    assert.equal(payload.collectionId, '7');
    assert.equal(payload.id, '');
    seen.push(payload.value);
    if (seen.length === 2) throw rpcError(grpc.status.ALREADY_EXISTS);
    if (seen.length === 3) throw rpcError(grpc.status.UNAVAILABLE);
  } });
  const rules = await parseRuleFile(csv('ID\n42\n42\n43\n44'));
  const result = await api.importRules({ rules, collectionId: '7' });
  assert.equal(probes, 1);
  assert.deepEqual(seen, ['42', '42', '43']);
  assert.equal(result.added, 1);
  assert.equal(result.duplicates, 1);
  assert.match(result.error, /связаться/);
  assert.equal(result.failedRule, 3);
});

const phrase = (value, comment = '') => ({ kind: 'phrase', value, priority: 0, comment });

test('batches across row and encoded byte limits, reporting the first failed rule after prior confirmations', async () => {
  const longComment = '📘'.repeat(1020);
  const rules = [...Array.from({ length: 100 }, (_, i) => phrase(String(i))), phrase('а', longComment),
    phrase('б', longComment), phrase('в'), phrase('г'), phrase('д')];
  const batches = [];
  const channel = {};
  let opened = 0;
  const api = createCatalogActions({ activeChannel() { opened++; return channel; }, async unary(method, payload, current) {
    assert.equal(method, 'importRules');
    assert.equal(current, channel);
    const rows = payload.rules;
    batches.push(rows.map(row => row.value));
    assert.ok(rows.every(row => row.collectionId === '7' && row.id === ''));
    if (batches.length === 3) return { added: 1, duplicates: 1, failedRow: 3, errorCode: 'NOT_FOUND' };
    return { added: rows.length - 1, duplicates: 1, failedRow: 0, errorCode: '' };
  } });
  const result = await api.importRules({ rules, collectionId: '7' });
  assert.equal(opened, 1);
  assert.deepEqual(batches, [rules.slice(0, 100).map(row => row.value), ['а'], ['б', 'в', 'г', 'д']]);
  assert.deepEqual([result.added, result.duplicates, result.failedRule], [100, 3, 104]);
  assert.match(result.error, /не нашёл/);
});

test('interrupted and inconsistent batch replies report only prior confirmed counts without replaying writes', async () => {
  for (const interrupt of [
    () => { throw rpcError(grpc.status.UNAVAILABLE); },
    () => ({ added: 20, duplicates: 0, failedRow: 1, errorCode: 'INVALID_ARGUMENT' }),
  ]) {
    let calls = 0;
    const api = createCatalogActions({ activeChannel: () => ({}), async unary(method) {
      assert.equal(method, 'importRules');
      if (++calls === 2) return interrupt();
      return { added: 90, duplicates: 10, failedRow: 0, errorCode: '' };
    } });
    const result = await api.importRules({ rules: Array(110).fill(phrase('тема')) });
    assert.equal(calls, 2);
    assert.deepEqual([result.added, result.duplicates, result.failedRule], [90, 10, 0]);
    assert.ok(result.error);
  }
});
