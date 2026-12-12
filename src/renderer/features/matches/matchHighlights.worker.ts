import { highlight } from './matchHighlights.ts';
import type { HighlightRequest } from './matchHighlights.ts';

globalThis.onmessage = ({ data }: MessageEvent<HighlightRequest>) => globalThis.postMessage(highlight(data));
