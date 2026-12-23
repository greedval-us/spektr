<script setup lang="ts">
import ActionIcon from '../../../shared/ActionIcon.vue';
import { useMembershipActions } from '../useMembershipActions.ts';
import SectionTabs from '../../../layout/SectionTabs.vue';
import { computed } from 'vue';
import { membershipTabs, pages, tabId, panelId } from '../../../resources/navigation.ts';
import { membershipText } from '../../../resources/sessions.js';
import { actions } from '../../../resources/workspace.js';
import { captureText } from '../../../resources/capture.js';
import MembershipFilters from './MembershipFilters.vue';
import MembershipBulkControls from './MembershipBulkControls.vue';
import MembershipList from './MembershipList.vue';
import WaitingTargetList from './WaitingTargetList.vue';
import ChatCapture from '../../capture/ui/ChatCapture.vue';
import MembershipDetails from './MembershipDetails.vue';
import GroupPagination from '../../../shared/GroupPagination.vue';

const props = defineProps({ accountName: { type: String, required: true } });
const categories = Object.values(membershipTabs);
const prefix = computed(() => 'session-' + props.accountName);
const emit = defineEmits<{ close: []; synced: [] }>();
const {
  page, selectedChat, snapshotUserId, category, selecting, chosen, selection, full, configure, isCurrent,
  pageNumber, loading, error, search, filter, navigate, overviewVisible, refreshPage, backToList,
  actionNotice, refreshSelection, toggleSelection, openDetails, closeCapture, afterRemoval,
} = useMembershipActions(() => props.accountName, () => emit('synced'));
</script>

<template>
  <dialog ref="dialog" class="session-targets-dialog" :data-session-targets="accountName"
    aria-labelledby="membership-window-title membership-window-account" @cancel.prevent="$emit('close')">
    <div class="membership-window-header">
      <div>
        <h2 id="membership-window-title" class="appearance-title">{{ pages.groups.label }}</h2>
        <span id="membership-window-account" class="field-hint" :title="accountName">{{ accountName }}</span>
      </div>
      <button ref="closeButton" class="ui-button action-button" data-session-targets-close type="button" autofocus
        @click="$emit('close')">{{ actions.close }}</button>
    </div>
    <ChatCapture v-if="selection" :selection="selection" :is-current="isCurrent" @refreshed="refreshSelection"
      @back="closeCapture()" @applied="closeCapture" />
    <MembershipDetails v-else-if="selectedChat" :account-name="accountName"
      @configure="configure(selectedChat ?? undefined)" @back="backToList" @removed="afterRemoval" />
    <div v-show="overviewVisible" class="membership-overview">
      <div class="workspace-heading-row">
        <SectionTabs :tabs="categories" v-model="category" :id-prefix="prefix"
          :label="membershipText.status" />
        <button type="button" class="ui-button action-button" data-session-refresh :disabled="loading"
          :title="actions.refresh" :aria-label="actions.refresh" @click="refreshPage()"><ActionIcon name="refresh" /></button>
      </div>
      <div v-for="tab in categories" v-show="category === tab.id" :id="panelId(prefix, tab.id)"
        :key="tab.id" role="tabpanel" :aria-labelledby="tabId(prefix, tab.id)" tabindex="0">
        <div v-if="category === tab.id" class="session-target-content">
          <template v-if="category === membershipTabs.joined.id">
            <MembershipFilters v-model:search="search" v-model:filter="filter">
              <button type="button" class="ui-button action-button" data-select-chats :disabled="!snapshotUserId"
                @click="toggleSelection">{{ selecting ? captureText.cancel : captureText.select }}</button>
            </MembershipFilters>
            <MembershipBulkControls v-if="selecting" :count="chosen.size" @configure="configure()" />
          </template>
          <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
          <p v-if="actionNotice" class="field-hint" role="status">{{ actionNotice }}</p>
          <MembershipList v-if="category === membershipTabs.joined.id && page && 'memberships' in page" :page="page" :label="tab.label"
            :selecting="selecting" :chosen="chosen" :full="full" :filtered="!!(search.trim() || filter)"
            @open="openDetails" @reset="search = ''; filter = ''" />
          <WaitingTargetList v-else-if="page && 'targets' in page" :targets="page.targets" :label="tab.label" />
          <p v-else-if="!page && !error" class="field-hint" role="status">{{ membershipText.loading }}</p>
          <GroupPagination scope="session" :label="membershipText.pages" :page="pageNumber" :has-next="!!page?.nextBeforeId"
            :busy="loading" @navigate="navigate" />
        </div>
      </div>
    </div>
  </dialog>
</template>
