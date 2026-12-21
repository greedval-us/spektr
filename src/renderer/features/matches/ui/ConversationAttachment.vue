<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, useTemplateRef } from 'vue';
import type { ConversationMessage } from '../../../api/types.ts';
import { useMatchesApi } from '../../../api/desktop.ts';

const props = defineProps<{ capture: string; message: ConversationMessage }>();
const api = useMatchesApi();
const container = useTemplateRef('container');
const source = ref('');
const busy = ref(false);
const failed = ref(false);
let observer: IntersectionObserver | undefined;
let disposed = false;

async function read() {
  if (busy.value) return;
  busy.value = true;
  failed.value = false;
  const { id, photo, filename } = props.message;
  try {
    const result = await api.readAttachment({ id: props.capture, messageId: id, photo });
    if (disposed) return;
    const bytes = Uint8Array.from(atob(result.base64), c => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: photo ? 'image/jpeg' : 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    if (photo) source.value = url;
    else {
      const link = document.createElement('a');
      link.href = url;
      link.download = filename.replace(/[\\/\u202a-\u202e]/gu, '_');
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  if (!props.message.photo || !container.value) return;
  observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer?.disconnect();
    void read();
  });
  observer.observe(container.value);
});
onBeforeUnmount(() => {
  disposed = true;
  observer?.disconnect();
  if (source.value) URL.revokeObjectURL(source.value);
});
</script>

<template>
  <div ref="container" :class="{ photo: message.photo }">
    <img v-if="source" :src="source" alt="Фото из сообщения" />
    <template v-else-if="!message.photo">
      <bdi>{{ message.filename }}</bdi> · {{ Math.ceil(Number(message.size) / 1024) }} КБ
      <small v-if="Number(message.size) > 3000000">Скачивание доступно до 3 МБ</small>
      <button v-else class="ui-button match-action" :disabled="busy" @click="read">Скачать</button>
    </template>
    <small v-if="busy">Загрузка…</small>
    <button v-if="failed" class="ui-button match-action" @click="read">Повторить загрузку</button>
  </div>
</template>

<style scoped>
.photo { display: grid; place-items: center; height: 230px; width: min(320px, 100%); }
img { width: 100%; height: 230px; object-fit: contain; }
small { display: block; }
</style>
