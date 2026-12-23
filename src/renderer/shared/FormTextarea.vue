<script setup lang="ts">
const value = defineModel<string>({ required: true });

function submit(event: KeyboardEvent) {
  const field = event.currentTarget as HTMLTextAreaElement;
  if (event.isComposing || event.repeat || field.readOnly) return;
  const button = field.form?.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (button && !button.matches(':disabled')) field.form?.requestSubmit(button);
}
</script>

<template>
  <textarea v-model="value" class="server-input" rows="2" aria-keyshortcuts="Control+Enter"
    title="Ctrl + Enter — отправить форму" @keydown.ctrl.enter.exact.prevent="submit" />
</template>

<style scoped>
textarea {
  field-sizing: content;
  line-height: 1.4;
  min-block-size: calc(2lh + 10px);
  max-block-size: max(4lh, min(30dvh, 14lh));
  resize: vertical;
}
</style>
