import { matchPreview } from '../../config/workspace.js';
import { phraseKey, originalOffsets } from '../../../shared/contracts/text.js';
import type { Reason } from '../../api/types.ts';

type Range = { start: number; end: number };
type Part = { text: string; marked: boolean };
type Phrase = Pick<Reason, 'kind' | 'value' | 'matchedText'>;
export type HighlightRequest = { id: number; text: string; reasons: Phrase[]; expanded: boolean };
export type HighlightResult = { id: number; parts: Part[]; truncated: boolean };
export type MatchPreview = Omit<HighlightResult, 'id'>;

export function highlight({ id, text, reasons, expanded }: HighlightRequest): HighlightResult {
  const body = matchBody(text, reasons);
  return { id, parts: expanded ? body.full : body.preview, truncated: body.truncated };
}

const previewPrefix = new RegExp(`^.{0,${matchPreview.maxCharacters}}`, 'su');
const leadingContext = new RegExp(`[^\n]{0,${matchPreview.contextCharacters}}$`, 'u');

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

function phraseRanges(text: string, keys: string[], until: number) {
  if (!keys.length) return [];

  const body: string = phraseKey(text);
  const positional = body.length === text.length && body === text.toLowerCase();
  let offsets: ReturnType<typeof originalOffsets> | undefined;
  let firstOutside: Range | undefined;
  const ends = new Uint32Array(until);
  const matchedStarts = positional ? ends : new Uint8Array(body.length);
  // Longer keys go first, so a start already matched cannot be improved.
  // Skip runs of known starts, even when a repetitive match follows a long prefix.
  for (const key of keys) {
    for (let i = body.indexOf(key); i >= 0; i = body.indexOf(key, i)) {
      if (!positional) offsets ??= originalOffsets(text);
      const start = offsets?.starts[i] ?? i;
      const end = offsets?.ends[i + key.length - 1] ?? i + key.length;
      if (start >= until) {
        // If the preview missed everything, reposition it at the earliest hit.
        if (!firstOutside || start < firstOutside.start) firstOutside = { start, end };
        break;
      }
      if (start === 0 && end >= until) return [{ start, end }];
      if (end > (ends[start] ?? 0)) ends[start] = end;
      if (!positional) matchedStarts[i] = 1;
      do { i++; } while (matchedStarts[i]);
      if (positional && i >= until) break;
    }
  }
  const merged = mergeRanges(ends);
  return !merged.length && firstOutside ? [firstOutside] : merged;
}

function segments(text: string, ranges: Range[], start: number, end: number) {
  const parts: Part[] = [];
  let cursor = start;
  for (const range of ranges) {
    if (range.end <= start) continue;
    if (range.start >= end) break;
    if (cursor < range.start) parts.push({ text: text.slice(cursor, range.start), marked: false });
    cursor = Math.min(end, range.end);
    parts.push({ text: text.slice(Math.max(start, range.start), cursor), marked: true });
  }
  if (cursor < end) parts.push({ text: text.slice(cursor, end), marked: false });
  return parts;
}

function previewLength(text: string) {
  const prefix = text.match(previewPrefix)?.[0] ?? '';
  return prefix.split('\n', matchPreview.maxLines).join('\n').length;
}

export function matchBody(text: string, reasons: readonly Phrase[]) {
  const keys = phraseKeys(reasons);
  let start = 0;
  let end = previewLength(text);
  let ranges = phraseRanges(text, keys, end);
  if (end === text.length) {
    const full = segments(text, ranges, 0, end);
    return { full, preview: full, truncated: false };
  }

  const first = ranges[0];
  if (first && first.end > end) {
    // A Unicode code point occupies at most two UTF-16 code units.
    const before = text.slice(Math.max(0, first.start - 2 * matchPreview.contextCharacters), first.start);
    const context = before.match(leadingContext)?.[0] ?? '';
    start = first.start - context.length;
    if (start) {
      end = start + previewLength(text.slice(start));
      ranges = phraseRanges(text, keys, end);
    }
  }
  const preview = segments(text, ranges, start, end);
  if (start > 0) preview.unshift({ text: '…', marked: false });
  if (end < text.length) preview.push({ text: '…', marked: false });
  let full: Part[] | undefined;
  return { preview, truncated: true, get full() {
    return full ??= segments(text, phraseRanges(text, keys, text.length), 0, text.length);
  } };
}
