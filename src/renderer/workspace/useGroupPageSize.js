import { onBeforeUnmount, ref } from 'vue';
import { groupPages } from '../config/workspace.js';

export function useGroupPageSize() {
  const viewport = window.matchMedia(groupPages.compactViewport);
  const read = () => viewport.matches ? groupPages.compact : groupPages.regular;
  const size = ref(read());
  const resize = () => { size.value = read(); };
  viewport.addEventListener('change', resize);
  onBeforeUnmount(() => viewport.removeEventListener('change', resize));
  return size;
}
