import { useSettingsApi } from '../api/desktop.ts';
import { defineStore } from 'pinia';
import { computed, reactive, ref } from 'vue';
import { DEFAULT_SETTINGS } from '../../shared/config/preferences.js';
import { preferenceErrors } from '../resources/settings.js';

export const usePreferencesStore = defineStore('preferences', () => {
  const api = useSettingsApi();
  const settings = ref(null);
  const readFailed = ref(false);
  const failedWrites = reactive(new Set());
  const latestWrite = new Map();
  const error = computed(() => {
    if (failedWrites.size) return preferenceErrors.save;
    return readFailed.value ? preferenceErrors.load : '';
  });

  async function load() {
    try {
      settings.value = await api.read();
      readFailed.value = false;
    } catch {
      settings.value ??= { ...DEFAULT_SETTINGS };
      readFailed.value = true;
    }
  }

  async function setPreference(key, value) {
    settings.value[key] = value;
    const change = Symbol(key);
    latestWrite.set(key, change);
    try {
      await api.set(key, value);
      if (latestWrite.get(key) === change) failedWrites.delete(key);
    } catch {
      if (latestWrite.get(key) === change) failedWrites.add(key);
    }
  }

  return { settings, readFailed, failedWrites, error, load, setPreference };
});
