import type { Membership, MembershipPage, MembershipQuery, MembershipDetails, TargetPage } from '../../../api/types.ts';
import { useTargetsApi } from '../../../api/desktop.ts';
import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { groupPages } from '../../../config/workspace.js';
import { membershipDetailsText } from '../../../resources/sessions.js';
import { membershipTabs, type MembershipTab } from '../../../resources/navigation.ts';

export const useSessionTargetsStore = defineStore('session-targets', () => {
  const api = useTargetsApi();
  const page = shallowRef<MembershipPage | TargetPage | null>(null);
  const snapshotUserId = ref('');
  const selectedChat = shallowRef<Membership | null>(null);
  const details = shallowRef<MembershipDetails | null>(null);
  const detailsLoading = ref(false);
  const detailsError = ref('');
  let requestId = 0;
  let viewId = 0;
  let detailsRequest = 0;

  function closeDetails() {
    ++detailsRequest;
    selectedChat.value = null;
    details.value = null;
    detailsLoading.value = false;
    detailsError.value = '';
  }

  async function openDetails(accountName: string, chat: Membership) {
    const id = ++detailsRequest;
    selectedChat.value = chat;
    details.value = null;
    detailsLoading.value = true;
    detailsError.value = '';
    try {
      const result = await api.getSessionMembership({ accountName, chatId: chat.chatId });
      if (id !== detailsRequest) return;
      if (result?.membership?.chatId !== chat.chatId) throw new Error(membershipDetailsText.invalid);
      details.value = result;
    } catch (cause) {
      if (id === detailsRequest) detailsError.value = cause instanceof Error && cause.message || membershipDetailsText.invalid;
    } finally {
      if (id === detailsRequest) detailsLoading.value = false;
    }
  }

  function resetPage() {
    ++requestId;
    page.value = null;
  }

  function reset(expected = viewId) {
    if (expected !== viewId) return;
    resetPage();
    snapshotUserId.value = '';
    closeDetails();
    return ++viewId;
  }

  async function load(accountName: string, category: MembershipTab, beforeId = '', refresh = false,
    limit: number = groupPages.regular, filters: Pick<MembershipQuery, 'kind' | 'search' | 'capture'> = {}) {
    const id = ++requestId;
    const query = { accountName, beforeId, limit };
    const result = category === membershipTabs.joined.id
      ? await api.listSessionMemberships({ ...query, refresh, ...filters })
      : await api.listSessionTargets({ ...query, category });
    if (id !== requestId) return;
    const memberships = 'memberships' in result ? result : undefined;
    const userId = memberships?.snapshotUserId ?? '';
    if (snapshotUserId.value !== userId) closeDetails();
    snapshotUserId.value = userId;
    const selected = selectedChat.value;
    if (selected) {
      const updated = memberships?.memberships.find(chat => chat.chatId === selected.chatId);
      if (updated) selectedChat.value = updated;
    }
    page.value = result;
    return result;
  }

  return { page, snapshotUserId, selectedChat, details, detailsLoading, detailsError,
    reset, resetPage, load, closeDetails, openDetails };
});
