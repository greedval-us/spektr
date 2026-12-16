import { highlight, needsHighlightWorker } from './matchHighlights.ts';
import type { HighlightRequest, HighlightResult, MatchPreview } from './matchHighlights.ts';
import type { RulesApi } from '../../api/types.ts';

type Publish = (value: MatchPreview) => void;
const createWorker = () => new Worker(new URL('./matchHighlights.worker.ts', import.meta.url), { type: 'module' });

// Heavy rows already display their plain preview. A failed worker must never move
// those scans onto the renderer thread, including on subsequent page refreshes.
function fallback(request: HighlightRequest, publish: Publish) {
  if (!needsHighlightWorker(request.text, request.reasons)) publish(highlight(request));
}

// One worker per panel. Dropping a row also drops the callback holding its data.
export class MatchHighlighter {
  #create: typeof createWorker;
  #worker: Worker | undefined;
  #unsubscribe: (() => void) | undefined;
  readonly #read: RulesApi['dictionarySnapshot'] | undefined;
  #failed = false;
  #nextId = 0;
  #activeId: number | undefined;
  #pending = new Map<number, { request: HighlightRequest; publish: Publish }>();

  constructor(create = createWorker, read?: RulesApi['dictionarySnapshot']) {
    this.#create = create;
    this.#read = read;
  }

  render(text: string, reasons: HighlightRequest['reasons'], expanded: boolean, publish: Publish) {
    const id = ++this.#nextId;
    const request = { id, text, expanded, reasons };
    if (this.#failed) fallback(request, publish);
    else {
      this.#pending.set(id, { request, publish });
      this.#dispatch();
    }
    return () => this.#pending.delete(id);
  }

  // Submit only one task at a time. Superseded queued rows can be dropped before
  // cloning their reasons or occupying the worker after a filter change.
  #dispatch() {
    if (this.#activeId !== undefined) return;
    const next = this.#pending.values().next().value;
    if (!next) return;
    const { request } = next;
    this.#activeId = request.id;
    try {
      this.#worker ??= this.#start();
      const reasons = request.reasons.map(({ kind, value, matchedText }) => ({ kind, value, matchedText }));
      this.#worker.postMessage({ ...request, reasons });
    } catch {
      this.#fallback();
    }
  }

  #start() {
    const worker = this.#create();
    const read = this.#read;
    if (read) {
      let known = '';
      let loading = false;
      const load = () => {
        if (loading) return;
        loading = true;
        void read(known).then(snapshot => {
          if (worker !== this.#worker || !snapshot) return;
          worker.postMessage({ snapshot });
          known = snapshot.stamp;
        }).catch(() => {
          if (worker === this.#worker && !known) worker.postMessage({ snapshot: undefined });
        }).finally(() => { loading = false; });
      };
      const timer = setInterval(load, 60_000);
      this.#unsubscribe = () => clearInterval(timer);
      load();
    }
    worker.onmessage = ({ data }: MessageEvent<HighlightResult>) => {
      if (worker !== this.#worker || data.id !== this.#activeId) return;
      this.#activeId = undefined;
      const entry = this.#pending.get(data.id);
      this.#pending.delete(data.id);
      this.#dispatch();
      entry?.publish(data);
    };
    worker.onerror = worker.onmessageerror = () => {
      if (worker === this.#worker) this.#fallback();
    };
    return worker;
  }

  #fallback() {
    this.#failed = true;
    const pending = [...this.#pending.values()];
    this.dispose();
    for (const { request, publish } of pending) fallback(request, publish);
  }

  dispose() {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#worker?.terminate();
    this.#worker = undefined;
    this.#activeId = undefined;
    this.#pending.clear();
  }
}
