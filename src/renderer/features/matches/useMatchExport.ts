import { onScopeDispose, ref, toRaw } from 'vue';
import type { MatchesApi } from '../../api/types.ts';
import type { MatchFilters } from './stores/matches.ts';
import { defaults } from './review.ts';

type Output = { count: number; file: Blob | null; error?: string };

function save(file: Blob, format: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'Spektr-' + new Date().toISOString().slice(0, 10) + '.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
}

export function useMatchExport(api: Pick<MatchesApi, 'listMatches'>, filters: () => MatchFilters) {
  const busy = ref(false);
  const count = ref(0);
  const error = ref('');
  let current: AbortController | undefined;

  function cancel() {
    current?.abort();
    current = undefined;
    busy.value = false;
  }
  onScopeDispose(cancel);

  async function download(format: 'xlsx' | 'csv') {
    if (busy.value) return;
    const job = current = new AbortController();
    busy.value = true;
    count.value = 0;
    error.value = '';
    let worker: Worker | undefined;
    try {
      const query = { ...filters(), review: { ...defaults, ...filters().review } };
      let beforeId = '';
      const cursors = new Set<string>();
      do {
        cursors.add(beforeId);
        const page = await api.listMatches({ ...query, beforeId, limit: 100 });
        job.signal.throwIfAborted();
        beforeId = page.nextBeforeId;
        if (beforeId && cursors.has(beforeId)) throw Error('Сервер повторил страницу.');
        worker ??= new Worker(new URL('./exportWorker.ts', import.meta.url), { type: 'module' });
        const encoder = worker;
        const result = await new Promise<Output>((resolve, reject) => {
          const abort = () => reject(job.signal.reason);
          job.signal.addEventListener('abort', abort, { once: true });
          encoder.onmessage = ({ data }: MessageEvent<Output>) => {
            job.signal.removeEventListener('abort', abort);
            resolve(data);
          };
          encoder.onerror = () => reject(Error('Не удалось сформировать файл.'));
          encoder.postMessage({ rows: toRaw(page.items), format, last: !beforeId });
        });
        job.signal.throwIfAborted();
        if (result.error) throw Error(result.error);
        count.value = result.count;
        if (result.file) save(result.file, format);
      } while (beforeId);
    } catch (cause) {
      if (!job.signal.aborted) error.value = (cause as Error).message;
    } finally {
      worker?.terminate();
      if (current === job) cancel();
    }
  }

  return { busy, count, error, download, cancel };
}
