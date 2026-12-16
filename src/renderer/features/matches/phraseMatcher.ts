import { phraseKey, originalOffsets } from '../../../shared/contracts/text.js';
import { LemmaIndex, LemmaText, type Lemmatizer } from '../../../shared/contracts/lemma-index.ts';
import type { Reason } from '../../api/types.ts';

export type Range = { start: number; end: number };
export type Phrase = Pick<Reason, 'kind' | 'value' | 'matchedText'>;

function phraseKeys(reasons: readonly Phrase[], dictionary?: Lemmatizer) {
  const keys = new Set<string>();
  const examples = new Set<string>();
  const lemmas = dictionary && new LemmaIndex<string>(dictionary);
  for (const { kind, matchedText, value } of reasons) {
    if (kind !== 'phrase' || !(matchedText || value)) continue;
    const literal = phraseKey(value || matchedText);
    if (!keys.has(literal)) lemmas?.add(literal, literal);
    keys.add(literal);
    if (matchedText) examples.add(phraseKey(matchedText));
  }
  // Saved evidence can predate the dictionary. Never extend a derived
  // Russian form into an unrelated word such as "настройки".
  for (const key of keys) examples.delete(key);
  const literals = [...keys, ...examples].sort((a, b) => b.length - a.length);
  return { literals, examples, lemmas };
}

const wordBoundary = /(?<![\p{L}\p{M}\p{N}_])|(?=[^\p{L}\p{M}\p{N}_]|$)/uy;
function boundaryAt(text: string, index: number) {
  wordBoundary.lastIndex = index;
  return wordBoundary.test(text);
}

function mergeRanges(ends: Uint32Array) {
  const merged: Range[] = [];
  for (let start = 0; start < ends.length; start++) {
    const end = ends[start];
    if (!end) continue;
    const previous = merged.at(-1);
    if (previous && start < previous.end) previous.end = Math.max(previous.end, end);
    else merged.push({ start, end });
  }
  return merged;
}

// Share normalization and the lazy Unicode offset map between the initial
// preview, the repositioned preview and the full message.
export class PhraseMatcher {
  readonly #text: string;
  readonly #body: string;
  readonly #analysis: LemmaText;
  readonly #keys: ReturnType<typeof phraseKeys>;
  readonly #positional: boolean;
  #offsets: ReturnType<typeof originalOffsets> | undefined;

  constructor(text: string, reasons: readonly Phrase[], dictionary?: Lemmatizer) {
    this.#text = text;
    this.#keys = phraseKeys(reasons, dictionary);
    this.#body = this.#keys.literals.length ? phraseKey(text) : '';
    this.#analysis = new LemmaText(this.#body);
    this.#positional = this.#body.length === text.length && this.#body === text.toLowerCase();
  }

  #originalRange(index: number, length: number): Range {
    if (this.#positional) return { start: index, end: index + length };
    const offsets = this.#offsets ??= originalOffsets(this.#text);
    return { start: offsets.starts[index] ?? index, end: offsets.ends[index + length - 1] ?? index + length };
  }

  // Record visible matches and return the first hit beyond the preview, if any.
  #collect(key: string, ends: Uint32Array, matchedStarts: Uint32Array | Uint8Array): Range | undefined {
    const example = this.#keys.examples.has(key) && /[а-яё]/u.test(key);
    for (let i = this.#body.indexOf(key); i >= 0; i = this.#body.indexOf(key, i)) {
      if (example && (!boundaryAt(this.#body, i) || !boundaryAt(this.#body, i + key.length))) {
        i++;
        continue;
      }
      const range = this.#originalRange(i, key.length);
      const { start, end } = range;
      if (start >= ends.length) return range;
      if (end > (ends[start] ?? 0)) ends[start] = end;
      if (start === 0 && end >= ends.length) break;
      // Longer keys go first, so a start already matched cannot be improved.
      if (!this.#positional) matchedStarts[i] = 1;
      do { i++; } while (matchedStarts[i]);
      if (this.#positional && i >= ends.length) break;
    }
  }

  find(until: number): Range[] {
    if (!this.#keys.literals.length) return [];
    let firstOutside: Range | undefined;
    const ends = new Uint32Array(until);
    const matchedStarts = this.#positional ? ends : new Uint8Array(this.#body.length);
    for (const key of this.#keys.literals) {
      const outside = this.#collect(key, ends, matchedStarts);
      if (outside && (!firstOutside || outside.start < firstOutside.start)) firstOutside = outside;
      const covering = ends[0];
      if (covering && covering >= until) return [{ start: 0, end: covering }];
    }
    for (const { start, end } of this.#keys.lemmas?.find(this.#analysis) ?? []) {
      const range = this.#originalRange(start, end - start);
      if (range.start >= until) {
        if (!firstOutside || range.start < firstOutside.start) firstOutside = range;
      } else ends[range.start] = Math.max(ends[range.start] ?? 0, range.end);
    }
    const merged = mergeRanges(ends);
    return !merged.length && firstOutside ? [firstOutside] : merged;
  }
}
