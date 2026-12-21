<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { avatarCacheKey, avatarOriginKey } from '../avatarCache.ts';

const props = defineProps<{ photo: string; initials: string }>();
const cache = inject(avatarCacheKey);
const origin = inject(avatarOriginKey);
const host = useTemplateRef('host');
const visible = ref(false);
const source = ref('');
const ready = ref(false);
let observer: IntersectionObserver | undefined;

onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    visible.value = !!entry?.isIntersecting;
  });
  if (host.value) observer.observe(host.value);
});
onBeforeUnmount(() => observer?.disconnect());

watch([visible, () => props.photo, () => origin?.().avatarSession, () => origin?.().account], ([shown, key], _, cleanup) => {
  source.value = '';
  ready.value = false;
  if (!shown || !key || !cache || !origin) return;
  // Skip feed rows that just flash past during scrolling.
  let active = true;
  let url = '';
  const load = async () => {
    const photo = await cache.get(key, origin());
    if (active && photo) source.value = url = URL.createObjectURL(photo);
  };
  const timer = key.endsWith('/0') ? setTimeout(load, 120) : undefined;
  cleanup(() => {
    clearTimeout(timer);
    active = false;
    if (url) URL.revokeObjectURL(url);
  });
  if (!timer) void load();
});
</script>

<template>
  <span ref="host" class="portrait" aria-hidden="true">
    <span v-if="!ready">{{ initials }}</span>
    <img v-if="source" :key="source" :src="source" alt="" :class="{ ready }"
      @load="ready = true" @error="ready = false" />
  </span>
</template>

<style scoped>
.portrait { display: grid; place-items: center; position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: 50%; }
img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; }
.ready { opacity: 1; }
</style>
