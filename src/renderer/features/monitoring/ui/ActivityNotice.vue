<script setup lang="ts">
import { withinAlertHours } from '../../../../shared/alertHours.js';
import { onScopeDispose, ref } from 'vue';
import { createPagePolling } from '../../../shared/pagePolling.ts';
import { useMatchesApi } from '../../../api/desktop.ts';

defineEmits<{ open: [] }>();
const api = useMatchesApi();
const notice = ref('');
let last: bigint | undefined;
let version = '';
let active = true;
async function read() {
  const { alerts, settings } = await api.getActivity();
  if (!active || !settings) return;
  const { startHour: start, endHour: end, revision } = settings;
  const enabled = withinAlertHours(start, end);
  const latest = BigInt(alerts[0]?.id || 0);
  if (last !== undefined && version === revision && enabled && latest > last) {
    const boundary = last;
    const fresh = alerts.filter(row => BigInt(row.id) > boundary);
    const hits = fresh.filter(row => row.event === 'match').length;
    notice.value = 'Новые совпадения · ' + hits + '   Предупреждения · ' + (fresh.length - hits);
  }
  if (!enabled || version !== revision) notice.value = '';
  version = revision;
  last = latest;
}
const poll = createPagePolling(read, () => {}, 30_000);
void poll.refresh();
onScopeDispose(() => { active = false; poll.stop(); });
</script>

<template>
  <aside v-if="notice" class="queue-toolbar" role="status">
    <button class="ui-button action-button" @click="notice = ''; $emit('open')">{{ notice }}</button>
    <button class="ui-button match-action" @click="notice = ''">Закрыть</button>
  </aside>
</template>
