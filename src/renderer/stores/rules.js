import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { groupPages } from '../config/workspace.js';
import { rulesText } from '../resources/rules.js';

export const useRulesStore = defineStore('rules', () => {
  const rules = shallowRef([]);
  const collections = shallowRef([]);
  const collectionId = ref('');
  const offset = ref(0);
  const limit = ref(groupPages.regular);
  const total = ref(0);
  const loaded = ref(false);
  const loading = ref(false);
  const changing = ref(false);
  const error = ref('');
  const page = computed(() => Math.floor(offset.value / limit.value) + 1);
  const hasNext = computed(() => offset.value + limit.value < total.value);
  let generation = 0;
  let readId = 0;

  function reset() {
    generation++;
    readId++;
    rules.value = [];
    collections.value = [];
    total.value = offset.value = 0;
    collectionId.value = error.value = '';
    limit.value = groupPages.regular;
    loading.value = loaded.value = changing.value = false;
  }

  async function read({ start = offset.value, collection = collectionId.value, size = limit.value } = {}) {
    const request = ++readId;
    if (collection !== collectionId.value || start !== offset.value || size !== limit.value) {
      loaded.value = false;
      rules.value = [];
    }
    collectionId.value = collection;
    offset.value = start;
    limit.value = size;
    loading.value = true;
    error.value = '';
    try {
      const result = await window.spektrTelegram.listRules({ offset: start, limit: size, collectionId: collection });
      if (request !== readId) return;
      collections.value = result.collections;
      // Another client can remove a collection or the last entry on a page.
      if (collection && !result.collections.some(item => item.id === collection)) {
        return read({ start: 0, collection: '', size });
      }
      const last = Math.floor(Math.max(result.total - 1, 0) / size) * size;
      if (start > last) return read({ start: last, collection, size });
      rules.value = result.rules;
      total.value = result.total;
      loaded.value = true;
    } catch (cause) {
      if (request === readId) error.value = cause.message || rulesText.loadFailed;
    } finally {
      if (request === readId) loading.value = false;
    }
  }

  async function change(method, payload) {
    if (changing.value) return false;
    const version = generation;
    changing.value = true;
    try {
      const result = await window.spektrTelegram[method](payload);
      if (generation !== version) return false;
      if (method === 'deleteCollection' && payload.id === collectionId.value) {
        await read({ start: 0, collection: '' });
      } else {
        await read();
      }
      if (generation !== version) return false;
      return method === 'importRules' ? result : true;
    } catch (cause) {
      if (generation === version) throw cause;
      return false;
    } finally {
      if (generation === version) changing.value = false;
    }
  }

  return {
    rules, collections, collectionId, offset, limit, total, loaded, loading, changing, error, page, hasNext, read, reset,
    saveRule: payload => change('saveRule', payload),
    importRules: payload => change('importRules', payload),
    deleteRule: payload => change('deleteRule', payload),
    saveCollection: payload => change('saveCollection', payload),
    deleteCollection: payload => change('deleteCollection', payload),
  };
});
