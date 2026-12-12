import { onScopeDispose, shallowRef } from 'vue';
import { importText as text } from '../../resources/ruleImport.js';
import type { ImportedRule } from './ruleImportRows.ts';

type FileResult = { rules: ImportedRule[] } | { error: string };
const newReader = () => new Worker(new URL('./ruleFile.worker.js', import.meta.url), { type: 'module' });

export function useRuleFile(createWorker = newReader) {
  const rules = shallowRef<ImportedRule[]>([]);
  const reading = shallowRef(false);
  const error = shallowRef('');
  let reader: Worker | undefined;

  function selectFile(event: Event) {
    reader?.terminate();
    reader = undefined;
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    rules.value = [];
    error.value = '';
    reading.value = Boolean(file);
    if (!file) return;
    let worker: Worker;
    try { worker = createWorker(); }
    catch {
      input.value = '';
      reading.value = false;
      error.value = text.badFile;
      return;
    }
    reader = worker;
    function finish(result: FileResult) {
      if (reader !== worker) return;
      worker.terminate();
      reader = undefined;
      reading.value = false;
      if ('error' in result) {
        error.value = result.error;
        input.value = '';
      } else {
        rules.value = result.rules;
      }
    }
    worker.onmessage = (event: MessageEvent<FileResult>) => finish(event.data);
    worker.onerror = () => finish({ error: text.badFile });
    try { worker.postMessage(file); }
    catch { finish({ error: text.badFile }); }
  }

  onScopeDispose(() => {
    reader?.terminate();
    reader = undefined;
  });
  return { rules, reading, error, selectFile };
}
