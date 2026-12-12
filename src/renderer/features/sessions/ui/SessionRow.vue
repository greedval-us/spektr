<script setup>
import { pages } from '../../../resources/navigation.js';
import { cleanupText } from '../../../resources/sessionCleanup.js';
import { deleteSessionText, sessionText } from '../../../resources/sessions.js';
import { accountLabel } from '../../../resources/workspace.js';
import { journalText } from '../../../resources/sessionErrors.js';

const props = defineProps({
  session: { type: Object, required: true },
  busy: Boolean,
});
const emit = defineEmits(['open', 'connect', 'cleanup', 'participation', 'delete', 'journal']);

function changeParticipation(input) {
  const enabled = input.checked;
  input.checked = props.session.acceptsJoins;
  emit('participation', enabled);
}
</script>

<template>
  <li class="session-row" :data-session-row="session.accountName">
    <div class="session-identity">
      <strong :title="session.accountName">{{ session.accountName }}</strong>
      <span class="session-state" :data-session-state="session.connected ? 'active' : 'inactive'">
        {{ session.connected ? sessionText.connected : sessionText.disconnected }}
      </span>
    </div>
    <button type="button" class="ui-button session-memberships-button" :data-session-targets-toggle="session.accountName"
      :aria-label="accountLabel(pages.groups.label, session.accountName) + ' · ' + (session.joinedCount ?? sessionText.countUnknown)"
      aria-haspopup="dialog" @click="emit('open', $event.currentTarget)">
      <span class="session-count-label">{{ pages.groups.label }}</span>
      <span data-session-count :class="{ 'unknown-count': session.joinedCount == null }">{{ session.joinedCount ?? sessionText.countUnknown }}</span>
      <span class="disclosure-chevron" aria-hidden="true"></span>
    </button>
    <div class="session-row-actions">
      <button class="ui-button session-journal-button" type="button" :data-session-errors-open="session.accountName"
        :aria-label="accountLabel(journalText.title, session.accountName)" aria-haspopup="dialog"
        @click="emit('journal', $event.currentTarget)">{{ journalText.title }}</button>
      <label v-if="session.connected" class="workspace-checkbox">
        <input type="checkbox" :checked="session.acceptsJoins" :disabled="busy" :data-session-participation="session.accountName"
          :aria-label="accountLabel(sessionText.joinAutomatically, session.accountName)" @change="changeParticipation($event.target)" />
        {{ sessionText.joinAutomatically }}
      </label>
      <button v-else class="ui-button action-button" type="button" :disabled="busy" @click="emit('connect')">{{ sessionText.connect }}</button>
      <button v-if="session.connected" class="ui-button session-cleanup-button" type="button" :disabled="busy"
        :data-session-cleanup="session.accountName" :aria-label="accountLabel(cleanupText.action, session.accountName)"
        :title="cleanupText.action" aria-haspopup="dialog" @click="emit('cleanup', $event.currentTarget)">{{ sessionText.cleanupShort }}</button>
      <button v-else class="ui-button session-cleanup-button" type="button" :disabled="busy"
        :data-session-delete="session.accountName" :aria-label="accountLabel(deleteSessionText.action, session.accountName)"
        aria-haspopup="dialog" @click="emit('delete', $event.currentTarget)">{{ deleteSessionText.action }}</button>
    </div>
  </li>
</template>
