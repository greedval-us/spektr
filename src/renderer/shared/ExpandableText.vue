<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue';

const props = defineProps<{ text: string }>();
const label = useTemplateRef('label');
const id = useId();
const expanded = ref(false);
const clipped = ref(false);

function measure() {
  const node = label.value;
  if (!expanded.value && node?.clientWidth) {
    clipped.value = node.scrollWidth > (node.parentElement?.clientWidth ?? node.clientWidth) || props.text.includes('\n');
  }
}
const observer = new ResizeObserver(measure);
onMounted(() => { if (label.value) observer.observe(label.value); });
onBeforeUnmount(() => observer.disconnect());
watch(() => props.text, () => { expanded.value = false; }, { flush: 'sync' });
watch([() => props.text, expanded], measure, { flush: 'post' });
</script>

<template>
  <span class="excerpt" :class="{ expanded }">
    <span ref="label" :id="id" dir="auto" :title="expanded ? undefined : text">{{ text }}</span>
    <button v-if="clipped" class="ui-button" type="button" :aria-expanded="expanded" :aria-controls="id"
      :title="expanded ? 'Свернуть' : 'Показать полностью'" :aria-label="expanded ? 'Свернуть' : 'Показать полностью'"
      @click="expanded = !expanded"><span class="disclosure-chevron" aria-hidden="true"></span></button>
  </span>
</template>

<style scoped>
.excerpt { display: flex; align-items: start; gap: 3px; min-width: 0; max-width: 100%; user-select: text; }
.excerpt > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.expanded > span { white-space: pre-wrap; overflow-wrap: anywhere; }
button { flex: none; width: 24px; height: 24px; color: var(--accent); }
button:focus-visible { outline-offset: -2px; }
.disclosure-chevron { transform: rotate(135deg); transition: transform var(--motion-fast); }
.expanded .disclosure-chevron { transform: rotate(-45deg); }
</style>
