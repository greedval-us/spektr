import assert from 'node:assert/strict';
import test from 'node:test';
import { matchBody as render } from '../src/renderer/features/matches/matchHighlights.ts';
import { RussianLemmatizer } from '../src/shared/contracts/russian-lemmatizer.ts';
import { readFile } from 'node:fs/promises';

const dictionary = new RussianLemmatizer(await readFile(new URL('../src/shared/contracts/russian.zip', import.meta.url)));
const matchBody = (text, reasons) => render(text, reasons, dictionary);

const phrase = (value, matchedText) => ({ kind: 'phrase', value, matchedText });
const marked = parts => parts.filter(part => part.marked).map(part => part.text);
const content = parts => parts.map(part => part.text).join('');

test('marks both the literal rule and its saved form in their original case, ignoring sender IDs', () => {
  const message = 'Встреча. На ВСТРЕЧУ и встречу 90555.';
  const body = matchBody(message, [phrase('встреча', 'встречу'), { kind: 'sender', value: '90555' }]);
  assert.deepEqual(marked(body.full), ['Встреча', 'ВСТРЕЧУ', 'встречу']);
  assert.equal(content(body.full), message);
  assert.equal(body.truncated, false);
});

test('legacy phrase values are literal and canonically equivalent text keeps its original spelling', () => {
  const message = '🙂 I\u0307 CAFE\u0301 café a.b axb <b> Е\u0308лка';
  const body = matchBody(message, [phrase('кафе', 'café'), phrase('A.B', ''), phrase('<b>'), phrase('ёлка')]);
  assert.deepEqual(marked(body.full), ['CAFE\u0301', 'café', 'a.b', '<b>', 'Е\u0308лка']);
  assert.equal(content(body.full), message);
});

test('unifies overlapping occurrences and duplicate reasons without duplicating text', () => {
  const message = 'ababa (abc), abc';
  const body = matchBody(message, [phrase('aba'), phrase('ba'), phrase('ABA'), phrase('ab'), phrase('bc')]);
  assert.deepEqual(marked(body.full), ['ababa', 'abc', 'abc']);
  assert.equal(content(body.full), message);
});

test('collapsed long and multiline messages show the first hit in context', () => {
  for (const lead of ['🙂'.repeat(250), 'л1\nл2\nл3\nл4\n']) {
    const message = lead + 'перед ВСТРЕЧЕЙ после' + '🙂'.repeat(200) + ' встречей';
    const body = matchBody(message, [phrase('встреча', 'встречей')]);
    assert.equal(body.truncated, true);
    assert.deepEqual(marked(body.preview), ['ВСТРЕЧЕЙ']);
    assert.match(content(body.preview), /^….*перед ВСТРЕЧЕЙ после.*…$/su);
    assert.equal(content(body.preview).isWellFormed(), true);
    assert.deepEqual(marked(body.full), ['ВСТРЕЧЕЙ', 'встречей']);
    assert.equal(content(body.full), message);
  }
});

test('a missing literal or sender-only reason preserves the initial four-line, 200-character preview', () => {
  const reasons = [phrase('совпадение'), { kind: 'sender', value: '123', matchedText: '123' }];
  for (const [message, expected] of [['123\n2\n3\n4\n5', '123\n2\n3\n4…'], ['🙂'.repeat(205), '🙂'.repeat(200) + '…']]) {
    const body = matchBody(message, reasons);
    assert.deepEqual(marked(body.preview), []);
    assert.equal(content(body.preview), expected);
  }
});

test('dense overlaps are merged by start while adjacent matches remain distinct', () => {
  const text = 'а'.repeat(4096);
  const reasons = Array.from({ length: 256 }, (_, i) => phrase('а'.repeat(i + 1)));
  const body = matchBody(text, reasons);
  assert.equal(body.truncated, true);
  assert.deepEqual(marked(body.full), [text]);
  assert.equal(body.full, body.full);
  assert.deepEqual(marked(matchBody('абаб', [phrase('аб')]).full), ['аб', 'аб']);
});

test('a late short hit is chosen before longer matches, including all visible overlapping reasons', () => {
  const message = '🙂'.repeat(300) + ' café ABCDEF ' + 'z'.repeat(225) + 'A\u0301bcdefghi';
  const body = matchBody(message, [phrase('Ábcdefghi'), phrase('bcdef'), phrase('abc'), phrase('cafe\u0301')]);
  assert.deepEqual(marked(body.preview), ['café', 'ABCDEF']);
  assert.deepEqual(marked(body.full), ['café', 'ABCDEF', 'A\u0301bcdefghi']);
  assert.equal(content(body.full), message);
});

test('an overlap crossing the edge expands the context without omitting later hits', () => {
  const message = 'x'.repeat(196) + 'abcdefg ' + 'x'.repeat(100) + 'END' + 'x'.repeat(250);
  const body = matchBody(message, [phrase('abc'), phrase('cdefg'), phrase('end')]);
  assert.deepEqual(marked(body.preview), ['abcdefg', 'END']);
  assert.equal(content(body.preview), '…' + message.slice(148, 348) + '…');
  assert.equal(content(body.full), message);
});

test('Russian lemma evidence belongs to whole words, not a substring inside another word', () => {
  const message = 'Настройки обновлены. Сроки стройки изменились. Стройка продолжается.';
  const body = matchBody(message, [phrase('стройка', 'стройки')]);
  assert.deepEqual(marked(body.full), ['стройки', 'Стройка']);
  assert.equal(content(body.full), message);
});

test('Russian lemma highlighting respects boundaries, normalized letters and legacy literals', () => {
  const text = 'Е\u0308лочки заёлочки ёлочками ёлочки_2';
  const reasons = [phrase('ёлочка', 'ёлочки')];
  assert.deepEqual(marked(matchBody(text, reasons).full), ['Е\u0308лочки', 'ёлочками']);
  assert.deepEqual(marked(matchBody('Настройки', [phrase('стройки')]).full), ['стройки']);
});

test('the dictionary finds all inflected phrases beyond the saved example and preserves offsets', () => {
  const text = 'İ 🙂 Маленькие дети, маленького ребёнка и маленьким детям.';
  const reasons = [phrase('маленький ребёнок', 'Маленькие дети')];
  assert.deepEqual(marked(render(text, reasons).full), ['Маленькие дети']);
  const body = matchBody(text, reasons);
  assert.deepEqual(marked(body.full), ['Маленькие дети', 'маленького ребёнка', 'маленьким детям']);
  assert.equal(content(body.full), text);
});
