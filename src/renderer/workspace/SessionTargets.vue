<script setup>
import { storeToRefs } from 'pinia';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import SectionTabs from '../layout/SectionTabs.vue';
import { pages } from '../resources/navigation.js';
import { formatSyncedAt, membershipSyncMessage, membershipTabs as categories, membershipText } from '../resources/sessions.js';
import { queueText, targetStatusLabel } from '../resources/targets.js';
import { actions } from '../resources/workspace.js';
import { useSessionTargetsStore } from '../stores/sessionTargets.js';
import { createPagePolling } from './pagePolling.js';
import MembershipDetails from './MembershipDetails.vue';
import GroupPagination from './GroupPagination.vue';
import { useGroupPageSize } from './useGroupPageSize.js';

const props = defineProps({ accountName: { type: String, required: true } });
const emit = defineEmits(['close', 'synced']);
const store = useSessionTargetsStore();
const { page, selectedChat } = storeToRefs(store);
const dialog = ref(null);
const closeButton = ref(null);
const category = ref('joined');
const pageSize = useGroupPageSize();
const listSize = ref(pageSize.value);
const cursors = ref(['']);
const beforeId = computed(() => cursors.value.at(-1));
const error = ref('');
const actionNotice = ref('');
const loading = ref(false);
let refreshPage;
let lastSyncedAt;
let detailButton;

const syncMessage = computed(() => category.value === 'joined' ? membershipSyncMessage(page.value) : '');
const syncedTime = computed(() => formatSyncedAt(page.value?.syncedAt));

function selectCategory(value) {
  if (category.value === value) return;
  cursors.value = [''];
  category.value = value;
}

function openDetails(chat, button) {
  detailButton = button;
  store.openDetails(props.accountName, chat);
}

async function backToList() {
  store.closeDetails();
  listSize.value = pageSize.value;
  await nextTick();
  (detailButton?.isConnected ? detailButton : closeButton.value)?.focus();
}

watch(pageSize, value => {
  if (!selectedChat.value) listSize.value = value;
});
watch(listSize, () => { cursors.value = ['']; });

async function afterRemoval(result) {
  actionNotice.value = queueText[result.status];
  await backToList();
  await refreshPage();
  emit('synced');
}

onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value?.close());

watch([() => props.accountName, category, beforeId, listSize], ([accountName, kind, cursor, limit], _, onCleanup) => {
  const pageScope = store.reset();
  error.value = '';
  let active = true;

  async function load(refresh = false) {
    loading.value = true;
    try {
      const result = await store.load(accountName, kind, cursor, refresh, limit);
      if (!active || !result) return;
      error.value = '';
      if (kind === 'joined' && result.syncedAt && lastSyncedAt !== result.syncedAt) {
        lastSyncedAt = result.syncedAt;
        emit('synced');
      }
      if (cursor && !(result.memberships ?? result.targets).length) cursors.value = [''];
    } finally {
      if (active) loading.value = false;
    }
  }

  const polling = createPagePolling(load, cause => { error.value = cause.message; });
  refreshPage = () => polling.refresh(() => load(true));
  onCleanup(() => {
    active = false;
    polling.stop();
    store.reset(pageScope);
  });
  polling.refresh();
}, { immediate: true });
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
    <MembershipDetails v-if="selectedChat" :account-name="accountName" @back="backToList" @removed="afterRemoval" />
    <div v-show="!selectedChat" class="membership-overview">
      <div class="workspace-heading-row">
        <SectionTabs :tabs="categories" :model-value="category" :id-prefix="'session-' + accountName"
          :label="membershipText.status" @update:model-value="selectCategory" />
        <button type="button" class="ui-button action-button" data-session-refresh :disabled="loading"
          @click="refreshPage()">{{ actions.refresh }}</button>
      </div>
      <div v-for="tab in categories" v-show="category === tab.id" :id="'session-' + accountName + '-panel-' + tab.id"
        :key="tab.id" role="tabpanel" :aria-labelledby="'session-' + accountName + '-tab-' + tab.id" tabindex="0">
        <div v-if="category === tab.id" class="session-target-content">
          <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
          <p v-if="actionNotice" class="field-hint" role="status">{{ actionNotice }}</p>
          <div v-if="category === 'joined' && page" :data-membership-sync-state="page.syncState">
            <p v-if="syncMessage" class="field-hint" role="status">{{ syncMessage }}</p>
            <p v-if="syncedTime" class="field-hint">{{ membershipText.updated }} <time :datetime="page.syncedAt">{{ syncedTime }}</time></p>
          </div>
          <ul v-if="category === 'joined' && page?.memberships.length" class="membership-list" :aria-label="tab.label">
            <li v-for="chat in page.memberships" :key="chat.chatId" :data-session-target-id="chat.chatId">
              <button type="button" class="ui-button membership-open" :data-membership-open="chat.chatId"
                @click="openDetails(chat, $event.currentTarget)">
                <span class="membership-name">
                  <strong>{{ chat.title }}</strong>
                  <span class="field-hint">{{ chat.kind === 'channel' ? membershipText.channel : membershipText.group }}<template v-if="chat.username"> · @{{ chat.username }}</template></span>
                </span>
                <span class="disclosure-chevron" aria-hidden="true"></span>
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
            {{ category === 'joined' ? membershipText.joinedEmpty : membershipText.waitingEmpty }}
          </p>
          <p v-else-if="!page && !error" class="field-hint" role="status">{{ membershipText.loading }}</p>
          <GroupPagination scope="session" :label="membershipText.pages" :page="cursors.length" :has-next="!!page?.nextBeforeId"
            :busy="loading" @navigate="$event === 'previous' ? cursors.pop() : cursors.push(page.nextBeforeId)" />
        </div>
      </div>
    </div>
  </dialog>
</template>
