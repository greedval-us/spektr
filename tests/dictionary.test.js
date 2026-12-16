import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { dictionaryActions } from '../src/main/grpc/dictionary.ts';
import { RussianLemmatizer } from '../src/shared/contracts/russian-lemmatizer.ts';
import { PersonalDictionary, Vocabulary, Wiktionary } from '../src/shared/contracts/vocabulary.ts';
import { matchBody } from '../src/renderer/features/matches/matchHighlights.ts';

const archive = name => readFile(new URL('../src/shared/contracts/' + name, import.meta.url));
const digest = data => createHash('sha256').update(data).digest('hex');
const primary = await archive('russian.zip');
const wiki = await archive('wiktionary.gz');
const state = { primaryHash: digest(primary), wikiHash: digest(wiki), revision: '1',
  entries: [{ lemma: 'чатбот', forms: ['чатботах', 'чатботами'] }] };

function transport(unary) {
  const active = {};
  return { activeChannel: () => active, isCurrent: channel => channel === active, unary };
}

test('shared dictionary settings activate all three sources for client highlights without redundant transfers', async () => {
  const api = dictionaryActions(transport(async method => {
    assert.equal(method, 'getDictionary');
    return state;
  }));
  const result = await api.dictionarySnapshot('');
  assert.equal(await api.dictionarySnapshot(result.stamp), null);
  const dictionary = new Vocabulary(new RussianLemmatizer(result.primary), new Wiktionary(result.wiki),
    new PersonalDictionary(result.entries));
  const text = 'О новых нейросетях и чатботах. С новыми нейросетями и чатботами!';
  const reasons = [{ kind: 'phrase', value: 'новая нейросеть и чатбот', matchedText: 'новых нейросетях и чатботах' }];
  assert.deepEqual(matchBody(text, reasons, dictionary).full.filter(p => p.marked).map(p => p.text),
    ['новых нейросетях и чатботах', 'новыми нейросетями и чатботами']);
});

test('personal edits only transfer entries and keep both loaded dictionaries in the worker', async () => {
  let current = state;
  const api = dictionaryActions(transport(async () => current));
  const initial = await api.dictionarySnapshot('');
  current = { ...state, revision: '2', entries: [{ lemma: 'тест', forms: ['тестик'] }] };
  const edit = await api.dictionarySnapshot(initial.stamp);
  assert.deepEqual(Object.keys(edit).sort(), ['entries', 'stamp']);
  assert.deepEqual(edit.entries, current.entries);
  assert.equal(await api.dictionarySnapshot(edit.stamp), null);
  const dictionary = new Vocabulary(new RussianLemmatizer(initial.primary), new Wiktionary(initial.wiki),
    new PersonalDictionary(initial.entries)).withPersonal(new PersonalDictionary(edit.entries));
  assert.ok(dictionary.lemmas('нейросетями').includes('нейросеть'));
  assert.ok(dictionary.lemmas('детей').includes('ребёнок'));
  assert.deepEqual(dictionary.lemmas('тестик'), ['тест']);
  assert.ok(!dictionary.lemmas('чатботах').includes('чатбот'));
});

test('reads changed archives in chunks, verifies the digest and retains active data on failures', async () => {
  let payload = Buffer.from('updated');
  const offsets = [];
  let hash = digest(payload);
  const api = dictionaryActions(transport(async (method, request) => {
    if (method === 'getDictionary') return { ...state, wikiHash: hash };
    assert.equal(method, 'readDictionaryPart');
    offsets.push(request.offset);
    const end = request.offset + 4;
    return { data: payload.subarray(request.offset, end), more: end < payload.length };
  }));
  const result = await api.dictionarySnapshot('');
  assert.deepEqual(result.wiki, payload);
  assert.deepEqual(offsets, [0, 4]);
  hash = digest('expected');
  payload = Buffer.from('wrong');
  assert.equal(await api.dictionarySnapshot(result.stamp), null);
  const fallback = await api.dictionarySnapshot('');
  assert.equal(fallback.stamp, 'bundled');
  assert.deepEqual(fallback.wiki, wiki);
  assert.deepEqual(fallback.entries, []);
});
