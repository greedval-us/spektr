<script setup>
import { storeToRefs } from 'pinia';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import SectionTabs from '../layout/SectionTabs.vue';
import { pages } from '../resources/navigation.js';
import { formatSyncedAt, membershipSyncMessage, membershipTabs as categories, membershipText } from '../resources/sessions.js';
import { queueText, targetStatusLabel } from '../resources/targets.js';
import { actions } from '../resources/workspace.js';
import { captureText } from '../resources/capture.js';
import { captureLimits } from '../../shared/config/capture.js';
import ChatCapture from './ChatCapture.vue';
import { useChatSelection } from './useChatSelection.js';
import { useSessionTargetsStore } from '../stores/sessionTargets.js';
import MembershipDetails from './MembershipDetails.vue';
import GroupPagination from './GroupPagination.vue';
import { useSessionTargetPages } from './useSessionTargetPages.js';

const props = defineProps({ accountName: { type: String, required: true } });
const emit = defineEmits(['close', 'synced']);
const store = useSessionTargetsStore();
const { page, selectedChat } = storeToRefs(store);
const { category, pageNumber, loading, error, search, filter, selectCategory, navigate, refreshPage, reloadPage } =
  useSessionTargetPages(() => props.accountName, store, () => emit('synced'));
const { selecting, chosen, selection, full, toggle, configure, reset } =
  useChatSelection(() => props.accountName, page, category);
const dialog = ref(null);
const closeButton = ref(null);
const actionNotice = ref('');
watch([category, search, filter, pageNumber, () => props.accountName], () => {
  actionNotice.value = '';
});
let detailButton;

const syncMessage = computed(() => category.value === 'joined' ? membershipSyncMessage(page.value) : '');
const syncedTime = computed(() => formatSyncedAt(page.value?.syncedAt));

function toggleSelection() {
  actionNotice.value = '';
  if (selecting.value) reset();
  else selecting.value = true;
}

function openDetails(chat, button) {
  if (selecting.value) return toggle(chat);
  actionNotice.value = '';
  detailButton = button;
  store.openDetails(props.accountName, chat);
}

async function closeCapture(count) {
  selection.value = null;
  if (count) {
    reset();
    store.closeDetails();
    actionNotice.value = captureText.applied(count);
  }
  await reloadPage();
  await nextTick();
  (dialog.value?.querySelector('[data-open-capture], [data-configure-selected], [data-select-chats]') || closeButton.value)?.focus();
}

async function backToList() {
  store.closeDetails();
  await nextTick();
  (detailButton?.isConnected ? detailButton : closeButton.value)?.focus();
}

async function afterRemoval(result) {
  actionNotice.value = queueText[result.status];
  await backToList();
  await refreshPage();
  emit('synced');
}

onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="session-targets-dialog" :data-session-targets="accountName"
    aria-labelledby="membership-window-title membership-window-account" @cancel.prevent="$emit('close')">
    <div class="membership-window-header">
      <div>
        <h2 id="membership-window-title" class="appearance-title">{{ pages.groups.label }}</h2>
        <span id="membership-window-account" class="field-hint">{{ accountName }}</span>
      </div>
      <button ref="closeButton" class="ui-button action-button" data-session-targets-close type="button" autofocus
        @click="$emit('close')">{{ actions.close }}</button>
    </div>
    <ChatCapture v-if="selection" :selection="selection" @back="closeCapture()" @applied="closeCapture" />
    <MembershipDetails v-else-if="selectedChat" :account-name="accountName" :can-configure="!!page?.snapshotUserId"
      @configure="configure(selectedChat)" @back="backToList" @removed="afterRemoval" />
    <div v-show="!selectedChat && !selection" class="membership-overview">
      <div class="workspace-heading-row">
        <SectionTabs :tabs="categories" :model-value="category" :id-prefix="'session-' + accountName"
          :label="membershipText.status" @update:model-value="selectCategory" />
        <button type="button" class="ui-button action-button" data-session-refresh :disabled="loading"
          @click="refreshPage()">{{ actions.refresh }}</button>
      </div>
      <div v-for="tab in categories" v-show="category === tab.id" :id="'session-' + accountName + '-panel-' + tab.id"
        :key="tab.id" role="tabpanel" :aria-labelledby="'session-' + accountName + '-tab-' + tab.id" tabindex="0">
        <div v-if="category === tab.id" class="session-target-content">
          <template v-if="category === 'joined'">
            <div class="membership-tools">
              <input v-model="search" type="search" class="server-input" data-chat-search
                :aria-label="captureText.search" :placeholder="captureText.search" :maxlength="captureLimits.searchLength" />
              <select v-model="filter" class="ui-select" data-chat-filter :aria-label="captureText.filter">
                <option v-for="(label, value) in captureText.filters" :key="value" :value="value">{{ label }}</option>
              </select>
              <button type="button" class="ui-button action-button" data-select-chats :disabled="!page?.snapshotUserId"
                @click="toggleSelection">{{ selecting ? captureText.cancel : captureText.select }}</button>
            </div>
            <div v-if="selecting" class="capture-actions">
              <span class="field-hint" role="status">{{ full ? captureText.limit(captureLimits.maxChats) : captureText.selected(chosen.size) }}</span>
              <button type="button" class="ui-button action-button action-primary" data-configure-selected
                :disabled="!chosen.size || !page?.snapshotUserId" @click="configure()">{{ captureText.configure }}</button>
            </div>
            <p v-if="page?.syncedAt && !page.snapshotUserId" class="field-hint">{{ captureText.outdated }}</p>
          </template>
          <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
          <p v-if="actionNotice" class="field-hint" role="status">{{ actionNotice }}</p>
          <div v-if="category === 'joined' && page" :data-membership-sync-state="page.syncState">
            <p v-if="syncMessage" class="field-hint" role="status">{{ syncMessage }}</p>
            <p v-if="syncedTime" class="field-hint">{{ membershipText.updated }} <time :datetime="page.syncedAt">{{ syncedTime }}</time></p>
          </div>
          <ul v-if="category === 'joined' && page?.memberships.length" class="membership-list" :aria-label="tab.label">
            <li v-for="chat in page.memberships" :key="chat.chatId" :data-session-target-id="chat.chatId">
              <button type="button" class="ui-button membership-open" :data-membership-open="chat.chatId"
                :aria-pressed="selecting ? chosen.has(chat.chatId) : undefined" :disabled="selecting && full && !chosen.has(chat.chatId)"
                @click="openDetails(chat, $event.currentTarget)">
                <span v-if="selecting" class="chat-check" aria-hidden="true">{{ chosen.has(chat.chatId) ? '✓' : '' }}</span>
                <span class="membership-name">
                  <strong>{{ chat.title }}</strong>
                  <span class="field-hint">{{ chat.kind === 'channel' ? membershipText.channel : membershipText.group }}<template v-if="chat.username"> · @{{ chat.username }}</template></span>
                </span>
                <span v-if="chat.paused || chat.scenarioName" class="capture-badge" :class="{ paused: chat.paused }">
                  {{ chat.paused ? captureText.paused : chat.scenarioName }}
                </span>
                <span v-if="!selecting" class="disclosure-chevron" aria-hidden="true"></span>
              </button>
            </li>
          </ul>
          <ul v-else-if="category === 'waiting' && page?.targets.length" class="workspace-list" :aria-label="tab.label">
            <li v-for="target in page.targets" :key="target.id" :data-session-target-id="target.id">
              <strong>{{ target.reference }}</strong>
              <span class="field-hint">{{ targetStatusLabel(target.status) }}</span>
              <span v-if="target.status === 'awaiting_approval' && target.nextCheckAt" class="field-hint">
                {{ queueText.nextCheck }} · <time :datetime="target.nextCheckAt">{{ formatSyncedAt(target.nextCheckAt) }}</time>
              </span>
            </li>
          </ul>
          <p v-else-if="page && (category === 'waiting' || page.syncedAt)" class="field-hint" role="status">
            <template v-if="category === 'joined' && (search.trim() || filter)">
              {{ captureText.noResults }}
              <button type="button" class="ui-button action-button" @click="search = ''; filter = ''">{{ captureText.reset }}</button>
            </template>
            <template v-else>{{ category === 'joined' ? membershipText.joinedEmpty : membershipText.waitingEmpty }}</template>
          </p>
          <p v-else-if="!page && !error" class="field-hint" role="status">{{ membershipText.loading }}</p>
          <GroupPagination scope="session" :label="membershipText.pages" :page="pageNumber" :has-next="!!page?.nextBeforeId"
            :busy="loading" @navigate="navigate" />
        </div>
      </div>
    </div>
  </dialog>
</template>
