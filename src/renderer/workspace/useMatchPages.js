import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
import { matchesText as text } from '../resources/matches.js';
import { createPagePolling } from './pagePolling.js';

export function useMatchPages(store) {
  const error = shallowRef('');
  let polling;
  let debounce;

  async function read(direction = 'current') {
    const owner = polling;
    await store.readPage(direction);
    if (owner === polling) error.value = '';
  }

  function startPolling(delay = 0) {
    clearTimeout(debounce);
    polling?.stop();
    polling = createPagePolling(() => read(), cause => { error.value = cause?.message || text.loadFailed; });
    if (delay) debounce = setTimeout(() => polling.refresh(), delay);
    else polling.refresh();
  }

  function filter(key, value, delay = 0) {
    store.setFilters({ [key]: value });
    error.value = '';
    startPolling(delay);
  }

  function refresh(direction = 'current') {
    clearTimeout(debounce);
    polling.refresh(() => read(direction));
  }

  onMounted(() => startPolling());
  onBeforeUnmount(() => {
    clearTimeout(debounce);
    polling?.stop();
  });

  return { error, filter, refresh };
}
