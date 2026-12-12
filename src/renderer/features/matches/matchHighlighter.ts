import { highlight } from './matchHighlights.ts';
import type { HighlightRequest, HighlightResult, MatchPreview } from './matchHighlights.ts';

type Publish = (value: MatchPreview) => void;
const createWorker = () => new Worker(new URL('./matchHighlights.worker.ts', import.meta.url), { type: 'module' });

// One worker per panel. Dropping a row also drops the callback holding its data.
export class MatchHighlighter {
  #create: typeof createWorker;
  #worker: Worker | undefined;
  #failed = false;
  #nextId = 0;
  #pending = new Map<number, { request: HighlightRequest; publish: Publish }>();

  constructor(create = createWorker) {
    this.#create = create;
  }

  render(text: string, reasons: HighlightRequest['reasons'], expanded: boolean, publish: Publish) {
    const id = ++this.#nextId;
    // Plain data only: Vue proxies and rule metadata need not cross this boundary.
    const request = { id, text, expanded, reasons: reasons.map(({ kind, value, matchedText }) => ({ kind, value, matchedText })) };
    if (this.#failed) publish(highlight(request));
    else {
      this.#pending.set(id, { request, publish });
      try {
        this.#worker ??= this.#start();
        this.#worker.postMessage(request);
      } catch {
        this.#fallback();
      }
    }
    return () => this.#pending.delete(id);
  }

  #start() {
    const worker = this.#create();
    worker.onmessage = ({ data }: MessageEvent<HighlightResult>) => {
      const entry = this.#pending.get(data.id);
      this.#pending.delete(data.id);
      entry?.publish(data);
    };
    worker.onerror = worker.onmessageerror = () => this.#fallback();
    return worker;
  }

  #fallback() {
    this.#failed = true;
    const pending = [...this.#pending.values()];
    this.dispose();
    for (const { request, publish } of pending) publish(highlight(request));
  }

  dispose() {
    this.#worker?.terminate();
    this.#worker = undefined;
    this.#pending.clear();
  }
}
