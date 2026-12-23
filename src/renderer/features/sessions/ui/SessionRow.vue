<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import type { Session } from '../../../api/types.ts';
import type { SessionDialogKind } from '../useSessionDialogs.ts';
import { pages } from '../../../resources/navigation.ts';
import { cleanupText } from '../../../resources/sessionCleanup.js';
import { deleteSessionText, sessionText } from '../../../resources/sessions.js';
import { accountLabel } from '../../../resources/workspace.js';
import { journalText } from '../../../resources/sessionErrors.js';
import { connectionLabel } from '../../../resources/sessionHealth.ts';
import SessionHealth from './SessionHealth.vue';

const props = defineProps<{ session: Session; busy: boolean }>();
const emit = defineEmits<{
  dialog: [kind: SessionDialogKind, button: HTMLButtonElement];
  connect: [];
  participation: [enabled: boolean];
}>();

function showDialog(kind: SessionDialogKind, event: MouseEvent) {
  const button = event.currentTarget;
  if (button instanceof HTMLButtonElement) emit('dialog', kind, button);
}

function changeParticipation(event: Event) {
  const input = event.currentTarget;
  if (!(input instanceof HTMLInputElement)) return;
  const enabled = input.checked;
  input.checked = props.session.acceptsJoins;
  emit('participation', enabled);
}
</script>

<template>
  <li class="session-row" :data-session-row="session.accountName">
    <div class="session-identity">
      <span class="session-monogram" aria-hidden="true">{{ session.accountName.slice(0, 1).toUpperCase() }}</span>
      <strong :title="session.accountName">{{ session.accountName }}</strong>
      <span class="session-state" :title="connectionLabel(session)" :data-session-state="session.connected ? 'active' : 'inactive'">
        {{ connectionLabel(session) }}
      </span>
    </div>
    <button type="button" class="ui-button session-memberships-button" data-row-action="primary" :data-session-targets-toggle="session.accountName"
      :title="pages.groups.label + ' · ' + (session.joinedCount ?? sessionText.countUnknown)"
      :aria-label="accountLabel(pages.groups.label, session.accountName) + ' · ' + (session.joinedCount ?? sessionText.countUnknown)"
      aria-haspopup="dialog" @click="showDialog('groups', $event)">
      <ActionIcon name="chat" /><span class="session-count-label">{{ pages.groups.label }}</span>
      <span data-session-count :class="{ 'unknown-count': session.joinedCount == null }">{{ session.joinedCount ?? sessionText.countUnknown }}</span>
      <span class="disclosure-chevron" aria-hidden="true"></span>
    </button>
    <div class="session-row-actions">
      <button class="ui-button tool-icon" type="button" data-row-action="journal" :data-session-errors-open="session.accountName"
        :aria-label="accountLabel(journalText.title, session.accountName)" aria-haspopup="dialog"
        :title="journalText.title" @click="showDialog('journal', $event)">
        <ActionIcon name="journal" />
      </button>
      <label v-if="session.connected" class="workspace-checkbox" :title="sessionText.joinAutomatically">
        <input type="checkbox" role="switch" data-row-action="participation" :checked="session.acceptsJoins" :disabled="busy" :data-session-participation="session.accountName"
          :aria-label="accountLabel(sessionText.joinAutomatically, session.accountName)" @change="changeParticipation" />
        <span>{{ sessionText.joinAutomatically }}</span>
      </label>
      <button v-else class="ui-button action-button" data-row-action="connect" type="button" :disabled="busy" @click="emit('connect')">{{ sessionText.connect }}</button>
      <button v-if="session.connected" class="ui-button tool-icon" type="button" :disabled="busy"
        data-row-action="cleanup" :data-session-cleanup="session.accountName" :aria-label="accountLabel(cleanupText.action, session.accountName)"
        :title="cleanupText.action" aria-haspopup="dialog" @click="showDialog('cleanup', $event)"><ActionIcon name="clean" /></button>
      <button v-else class="ui-button tool-icon" type="button" :disabled="busy"
        :title="deleteSessionText.action" data-row-action="delete" :data-session-delete="session.accountName" :aria-label="accountLabel(deleteSessionText.action, session.accountName)"
        aria-haspopup="dialog" @click="showDialog('delete', $event)"><ActionIcon name="remove" /></button>
    </div>
    <SessionHealth v-if="session.collectionState || session.reconnectAt || session.restricted" :session="session" />
  </li>
</template>
