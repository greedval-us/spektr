import { phraseKey, originalOffsets } from '../../../shared/contracts/text.js';
import type { Reason } from '../../api/types.ts';

export type Range = { start: number; end: number };
export type Phrase = Pick<Reason, 'kind' | 'value' | 'matchedText'>;

function phraseKeys(reasons: readonly Phrase[]) {
  const keys = new Set<string>();
  for (const { kind, matchedText, value } of reasons) {
    if (kind === 'phrase' && (matchedText || value)) keys.add(phraseKey(matchedText || value));
  }
  return [...keys].sort((a, b) => b.length - a.length);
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
  readonly #keys: readonly string[];
  readonly #positional: boolean;
  #offsets: ReturnType<typeof originalOffsets> | undefined;

  constructor(text: string, reasons: readonly Phrase[]) {
    this.#text = text;
    this.#keys = phraseKeys(reasons);
    this.#body = this.#keys.length ? phraseKey(text) : '';
    this.#positional = this.#body.length === text.length && this.#body === text.toLowerCase();
  }

  #originalRange(index: number, length: number): Range {
    if (this.#positional) return { start: index, end: index + length };
    const offsets = this.#offsets ??= originalOffsets(this.#text);
    return { start: offsets.starts[index] ?? index, end: offsets.ends[index + length - 1] ?? index + length };
  }

  // Record visible matches and return the first hit beyond the preview, if any.
  #collect(key: string, ends: Uint32Array, matchedStarts: Uint32Array | Uint8Array): Range | undefined {
    for (let i = this.#body.indexOf(key); i >= 0; i = this.#body.indexOf(key, i)) {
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
    if (!this.#keys.length) return [];
    let firstOutside: Range | undefined;
    const ends = new Uint32Array(until);
    const matchedStarts = this.#positional ? ends : new Uint8Array(this.#body.length);
    for (const key of this.#keys) {
      const outside = this.#collect(key, ends, matchedStarts);
      if (outside && (!firstOutside || outside.start < firstOutside.start)) firstOutside = outside;
      const covering = ends[0];
      if (covering && covering >= until) return [{ start: 0, end: covering }];
    }
    const merged = mergeRanges(ends);
    return !merged.length && firstOutside ? [firstOutside] : merged;
  }
}
