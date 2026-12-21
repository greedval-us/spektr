<script setup lang="ts">
const paths = {
  read: 'M5 12l4 4L19 6',
  readAll: 'M2 12l5 5L17 6M11 15l2 2L23 6',
  unread: 'M13 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6M3 7l9 6 5-3.3M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  chat: 'M7 18H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7l-5 4v-4ZM7 9h10M7 13h6',
  add: 'M12 5v14M5 12h14',
  edit: 'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5ZM14 6l4 4',
  close: 'M6 6l12 12M18 6 6 18',
  refresh: 'M20 10a8 8 0 1 0-1 6M20 4v6h-6',
  chart: 'M3 3v17h18M8 15v-4m5 4V6m5 9V9',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  journal: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 8h8m-8 4h8m-8 4h4',
  clean: 'm14 10 6-7M9 11l5-1 3 4-4 6H3l6-9Zm0 0 6 6m2 3h4',
  remove: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  bell: 'M5 10a7 7 0 1 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7Zm5 10q2 2 4 0',
  backup: 'M4 6c0-5 16-5 16 0s-16 5-16 0v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0',
  expand: 'M9 5H5v4M15 5h4v4M5 15v4h4m10-4v4h-4',
  adjust: 'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m8 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
};
defineProps<{ name: keyof typeof paths }>();
</script>

<template>
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path :d="paths[name]" />
  </svg>
</template>
