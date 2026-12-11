<script setup>
import { storeToRefs } from 'pinia';
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import SectionTabs from '../layout/SectionTabs.vue';
import { pages } from '../resources/navigation.js';
import { formatSyncedAt, membershipTabs as categories, membershipText } from '../resources/sessions.js';
import { queueText, targetStatusLabel } from '../resources/targets.js';
import { actions } from '../resources/workspace.js';
import { captureText } from '../resources/capture.js';
import MembershipFilters from './MembershipFilters.vue';
import MembershipBulkControls from './MembershipBulkControls.vue';
import MembershipList from './MembershipList.vue';
import ChatCapture from './ChatCapture.vue';
import { useChatSelection } from './useChatSelection.js';
import { useSessionTargetsStore } from '../stores/sessionTargets.js';
import MembershipDetails from './MembershipDetails.vue';
import GroupPagination from './GroupPagination.vue';
import { useSessionTargetPages } from './useSessionTargetPages.js';

const props = defineProps({ accountName: { type: String, required: true } });
const emit = defineEmits(['close', 'synced']);
const store = useSessionTargetsStore();
const { page, selectedChat, snapshotUserId } = storeToRefs(store);
const { category, pageNumber, loading, error, search, filter, navigate, refreshPage, reloadPage } =
  useSessionTargetPages(() => props.accountName, store, () => emit('synced'));
const { selecting, chosen, selection, full, toggle, configure, reconcile, reset, isCurrent } =
  useChatSelection(() => props.accountName, snapshotUserId, category);
const dialog = ref(null);
const closeButton = ref(null);
const actionNotice = ref('');
watch([category, search, filter, pageNumber, () => props.accountName], () => {
  actionNotice.value = '';
});
let detailButton;

function refreshSelection(chats) {
  reconcile(chats);
  if (!selectedChat.value) return;
  if (chats.length) selectedChat.value = chats[0];
  else store.closeDetails();
}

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
    <ChatCapture v-if="selection" :selection="selection" :is-current="isCurrent" @refreshed="refreshSelection"
      @back="closeCapture()" @applied="closeCapture" />
    <MembershipDetails v-else-if="selectedChat" :account-name="accountName" :can-configure="!!snapshotUserId"
      @configure="configure(selectedChat)" @back="backToList" @removed="afterRemoval" />
    <div v-show="!selectedChat && !selection" class="membership-overview">
      <div class="workspace-heading-row">
        <SectionTabs :tabs="categories" v-model="category" :id-prefix="'session-' + accountName"
          :label="membershipText.status" />
        <button type="button" class="ui-button action-button" data-session-refresh :disabled="loading"
          @click="refreshPage()">{{ actions.refresh }}</button>
      </div>
      <div v-for="tab in categories" v-show="category === tab.id" :id="'session-' + accountName + '-panel-' + tab.id"
        :key="tab.id" role="tabpanel" :aria-labelledby="'session-' + accountName + '-tab-' + tab.id" tabindex="0">
        <div v-if="category === tab.id" class="session-target-content">
          <template v-if="category === 'joined'">
            <MembershipFilters v-model:search="search" v-model:filter="filter">
              <button type="button" class="ui-button action-button" data-select-chats :disabled="!snapshotUserId"
                @click="toggleSelection">{{ selecting ? captureText.cancel : captureText.select }}</button>
            </MembershipFilters>
            <MembershipBulkControls v-if="selecting" :count="chosen.size" @configure="configure()" />
          </template>
          <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
          <p v-if="actionNotice" class="field-hint" role="status">{{ actionNotice }}</p>
          <MembershipList v-if="category === 'joined' && page" :page="page" :label="tab.label"
            :selecting="selecting" :chosen="chosen" :full="full" :filtered="!!(search.trim() || filter)"
            @open="openDetails" @reset="search = ''; filter = ''" />
          <ul v-else-if="category === 'waiting' && page?.targets.length" class="workspace-list" :aria-label="tab.label">
            <li v-for="target in page.targets" :key="target.id" :data-session-target-id="target.id">
              <strong>{{ target.reference }}</strong>
              <span class="field-hint">{{ targetStatusLabel(target.status) }}</span>
              <span v-if="target.status === 'awaiting_approval' && target.nextCheckAt" class="field-hint">
                {{ queueText.nextCheck }} · <time :datetime="target.nextCheckAt">{{ formatSyncedAt(target.nextCheckAt) }}</time>
              </span>
            </li>
          </ul>
          <p v-else-if="page" class="field-hint" role="status">{{ membershipText.waitingEmpty }}</p>
          <p v-else-if="!page && !error" class="field-hint" role="status">{{ membershipText.loading }}</p>
          <GroupPagination scope="session" :label="membershipText.pages" :page="pageNumber" :has-next="!!page?.nextBeforeId"
            :busy="loading" @navigate="navigate" />
        </div>
      </div>
    </div>
  </dialog>
</template>
