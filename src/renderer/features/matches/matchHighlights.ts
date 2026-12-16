import { matchPreview } from '../../config/workspace.js';
import type { Lemmatizer } from '../../../shared/contracts/lemma-index.ts';
import { PhraseMatcher, type Phrase, type Range } from './phraseMatcher.ts';

type Part = { text: string; marked: boolean };
export type HighlightRequest = { id: number; text: string; reasons: Phrase[]; expanded: boolean };
export type HighlightResult = { id: number; parts: Part[]; truncated: boolean };
export type MatchPreview = Omit<HighlightResult, 'id'>;

export function needsHighlightWorker(text: string, reasons: readonly Phrase[]) {
  return text.length * reasons.length > matchPreview.maxSyncHighlightWork;
}

export function needsDictionary(reasons: readonly Phrase[]) {
  return reasons.some(reason => reason.kind === 'phrase' && /[а-яё]/iu.test(reason.value));
}

export function highlight({ id, text, reasons, expanded }: HighlightRequest, dictionary?: Lemmatizer): HighlightResult {
  const body = matchBody(text, reasons, dictionary);
  return { id, parts: expanded ? body.full : body.preview, truncated: body.truncated };
}

const previewPrefix = new RegExp(`^.{0,${matchPreview.maxCharacters}}`, 'su');
const leadingContext = new RegExp(`[^\n]{0,${matchPreview.contextCharacters}}$`, 'u');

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

export function matchBody(text: string, reasons: readonly Phrase[], dictionary?: Lemmatizer) {
  const matcher = new PhraseMatcher(text, reasons, dictionary);
  let start = 0;
  let end = previewLength(text);
  let ranges = matcher.find(end);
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
      ranges = matcher.find(end);
    }
  }
  const preview = segments(text, ranges, start, end);
  if (start > 0) preview.unshift({ text: '…', marked: false });
  if (end < text.length) preview.push({ text: '…', marked: false });
  let full: Part[] | undefined;
  return { preview, truncated: true, get full() {
    return full ??= segments(text, matcher.find(text.length), 0, text.length);
  } };
}
