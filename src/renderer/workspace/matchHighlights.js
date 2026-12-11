import { matchPreview } from '../config/workspace.js';

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const previewPrefix = new RegExp(`^.{0,${matchPreview.maxCharacters}}`, 'su');
const leadingContext = new RegExp(`[^\n]{0,${matchPreview.contextCharacters}}$`, 'u');

function phraseKey(text) {
  return text.normalize('NFC').toLowerCase().normalize('NFC');
}

// A folded grapheme may be longer (İ) or shorter (е + ◌̈) than the original.
function originalOffsets(text) {
  const starts = [];
  const ends = [];
  for (const { segment, index } of graphemes.segment(text)) {
    const key = phraseKey(segment);
    const positional = key.length === segment.length && key === segment.toLowerCase();
    for (let i = 0; i < key.length; i++) {
      starts.push(positional ? index + i : index);
      ends.push(positional ? index + i + 1 : index + segment.length);
    }
  }
  return { starts, ends };
}

function phraseRanges(text, reasons) {
  const keys = new Set();
  for (const { kind, matchedText, value } of reasons) {
    if (kind === 'phrase' && (matchedText || value)) keys.add(phraseKey(matchedText || value));
  }
  if (!keys.size) return [];

  const body = phraseKey(text);
  const positional = body.length === text.length && body === text.toLowerCase();
  let offsets;
  const hits = [];
  for (const key of keys) {
    for (let i = body.indexOf(key); i >= 0; i = body.indexOf(key, i + 1)) {
      if (!positional) offsets ??= originalOffsets(text);
      const start = offsets ? offsets.starts[i] : i;
      const end = offsets ? offsets.ends[i + key.length - 1] : i + key.length;
      hits.push({ start, end });
    }
  }
  hits.sort((a, b) => a.start - b.start);
  const merged = [];
  for (const hit of hits) {
    const previous = merged.at(-1);
    if (previous && hit.start < previous.end) previous.end = Math.max(previous.end, hit.end);
    else merged.push(hit);
  }
  return merged;
}

function segments(text, ranges, start, end) {
  const parts = [];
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

function previewLength(text) {
  const prefix = text.match(previewPrefix)[0];
  return prefix.split('\n', matchPreview.maxLines).join('\n').length;
}

export function matchBody(text, reasons) {
  const ranges = phraseRanges(text, reasons);
  const full = segments(text, ranges, 0, text.length);
  let start = 0;
  let end = previewLength(text);
  if (end === text.length) return { full, preview: full, truncated: false };

  const first = ranges[0];
  if (first && first.end > end) {
    // A Unicode code point occupies at most two UTF-16 code units.
    const before = text.slice(Math.max(0, first.start - 2 * matchPreview.contextCharacters), first.start);
    const context = before.match(leadingContext)[0];
    start = first.start - context.length;
    end = start + previewLength(text.slice(start));
  }
  const preview = segments(text, ranges, start, end);
  if (start > 0) preview.unshift({ text: '…', marked: false });
  if (end < text.length) preview.push({ text: '…', marked: false });
  return { full, preview, truncated: true };
}
