<script setup lang="ts">
import { onBeforeUnmount, useId, useTemplateRef, watchPostEffect } from 'vue';
import ActionIcon from './ActionIcon.vue';

const props = defineProps<{ title: string; wide?: boolean }>();
const open = defineModel<boolean>({ required: true });
const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const headingId = useId();

watchPostEffect(() => {
  const element = dialog.value;
  if (!element) return;
  if (open.value && !element.open) {
    element.showModal();
    element.scrollTop = 0;
  } else if (!open.value && element.open) element.close();
});
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="detail-dialog" :class="{ wide: props.wide }" :aria-labelledby="headingId"
    @cancel.prevent="open = false">
    <header>
      <h2 :id="headingId">{{ title }}</h2>
      <button type="button" class="ui-button tool-icon dialog-dismiss" autofocus title="Закрыть"
        aria-label="Закрыть" @click="open = false"><ActionIcon name="close" /></button>
    </header>
    <div class="detail-content"><slot /></div>
  </dialog>
</template>

<style scoped>
.detail-dialog {
  --inset: clamp(14px, 3vw, 24px);
  width: min(42rem, calc(100vw - 24px));
  max-width: none;
  max-height: min(88dvh, 54rem);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 0;
  border-radius: var(--radius-panel);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 24px 85px #09183338, 0 4px 16px #09183317;
  font: var(--type-control)/1.5 var(--ui-font);
  text-align: start;
  white-space: normal;
  overflow-wrap: anywhere;
  user-select: text;
  scroll-padding-block-start: 5rem;
}
.wide { width: min(56rem, calc(100vw - 24px)); }
.detail-dialog::backdrop { background: light-dark(#11233c47, #020815a6); }
header {
  position: sticky; top: 0; z-index: 2; background: var(--surface);
  display: flex; align-items: center; gap: 12px; justify-content: space-between;
  padding: 13px var(--inset); border-bottom: 1px solid var(--line);
}
h2 { margin: 0; font-size: calc(1.12rem * var(--text-scale)); line-height: 1.3; font-weight: 650; }
.detail-content { padding: var(--inset); }
</style>
