import { shallowRef } from 'vue';
import type { Directory } from '../api/types.ts';

// Only acknowledge a version once the owning store has applied that exact response.
export function useCollectionDirectory<T>(equal: (item: T, old: T) => boolean = Object.is) {
  const collections = shallowRef<T[]>([]);
  let version: string | undefined = '';

  function reset() {
    collections.value = [];
    version = '';
  }

  function query() {
    return version === undefined ? {} : { knownCollectionsVersion: version };
  }

  function apply(page: Directory<T>) {
    const incoming = page.collections;
    if (incoming === null) return;
    version = page.collectionsVersion;
    // Older servers always send a full snapshot. Keep stable references on unchanged polls.
    const current = collections.value;
    if (!version && current.length === incoming.length && incoming.every((item, index) => {
      const old = current[index];
      return old !== undefined && equal(item, old);
    })) return;
    collections.value = incoming;
  }

  return { collections, query, apply, reset };
}
