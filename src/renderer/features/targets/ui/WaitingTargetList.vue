<script setup lang="ts">
import ExpandableText from '../../../shared/ExpandableText.vue';
import { readingLabel } from '../../../resources/sessionHealth.ts';
import { targetStatus } from '../../../../shared/contracts/targets.js';
import { formatSyncedAt, membershipText } from '../../../resources/sessions.js';
import { queueText, targetStatusLabel } from '../../../resources/targets.js';

interface WaitingTarget {
  id: string;
  reference: string;
  status: string;
  nextCheckAt?: string;
  readingState?: string;
}
defineProps<{ targets: WaitingTarget[]; label: string }>();
</script>

<template>
  <ul v-if="targets.length" class="workspace-list waiting-list" :aria-label="label">
    <li v-for="target in targets" :key="target.id" :data-session-target-id="target.id">
      <ExpandableText class="waiting-reference" :text="target.reference" />
      <span class="field-hint">{{ targetStatusLabel(target.status) }}</span>
      <span v-if="readingLabel(target.readingState)" class="field-hint">{{ readingLabel(target.readingState) }}</span>
      <span v-if="target.status === targetStatus.awaitingApproval && target.nextCheckAt" class="field-hint">
        {{ queueText.nextCheck }} · <time :datetime="target.nextCheckAt">{{ formatSyncedAt(target.nextCheckAt) }}</time>
      </span>
    </li>
  </ul>
  <p v-else class="field-hint" role="status">{{ membershipText.waitingEmpty }}</p>
</template>
