import { computed, onMounted, reactive, ref, watchEffect } from 'vue';
import { DEFAULT_SETTINGS } from '../../shared/preferences.js';

export function useSettings() {
  const settings = ref(null);
  const readFailed = ref(false);
  const failedWrites = reactive(new Set());
  const latest = new Map();

  onMounted(async () => {
    try {
      settings.value = await window.spektrSettings.read();
    } catch {
      readFailed.value = true;
      settings.value = { ...DEFAULT_SETTINGS };
    }
  });

  watchEffect(() => {
    if (!settings.value) return;
    const { theme, fontFamily, fontSize, palette } = settings.value;
    Object.assign(document.documentElement.dataset, { theme, fontFamily, fontSize, palette });
  });

  async function setPreference(key, value) {
    settings.value[key] = value;
    // An older reply must not change the status of a more recent choice.
    const change = Symbol(key);
    latest.set(key, change);
    try {
      await window.spektrSettings.set(key, value);
      if (latest.get(key) === change) failedWrites.delete(key);
    } catch {
      if (latest.get(key) === change) failedWrites.add(key);
    }
  }

  const error = computed(() => {
    if (failedWrites.size) return 'Не удалось сохранить настройки. Проверьте доступ к папке профиля.';
    if (readFailed.value) return 'Не удалось загрузить настройки. Используются стандартные значения.';
    return '';
  });
  return { settings, setPreference, error };
}
