<script setup lang="ts">
import { onBeforeUnmount, useId, useTemplateRef, watchPostEffect } from 'vue';
import ActionIcon from './ActionIcon.vue';

const props = defineProps<{ title: string; wide?: boolean; compact?: boolean; focusField?: boolean }>();
const open = defineModel<boolean>({ required: true });
const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const content = useTemplateRef('content');
const headingId = useId();

watchPostEffect(() => {
  const element = dialog.value;
  if (!element) return;
  if (open.value && !element.open) {
    element.showModal();
    content.value?.scrollTo({ top: 0 });
  } else if (!open.value && element.open) element.close();
});
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="detail-dialog" :class="{ wide: props.wide, compact: props.compact }" :aria-labelledby="headingId"
    @cancel.prevent="open = false">
    <header>
      <h2 :id="headingId" :title="title">{{ title }}</h2>
      <button type="button" class="ui-button tool-icon dialog-dismiss" :autofocus="!focusField" title="Закрыть"
        aria-label="Закрыть" @click="open = false"><ActionIcon name="close" /></button>
    </header>
    <div ref="content" class="detail-content"><slot /></div>
    <footer v-if="$slots.actions" class="dialog-footer"><slot name="actions" /></footer>
  </dialog>
</template>
