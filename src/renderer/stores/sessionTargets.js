import { useTargetsApi } from '../api/desktop.ts';
import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { groupPages } from '../config/workspace.js';
import { membershipDetailsText } from '../resources/sessions.js';

export const useSessionTargetsStore = defineStore('session-targets', () => {
  const api = useTargetsApi();
  const page = shallowRef(null);
  const snapshotUserId = ref('');
  const selectedChat = shallowRef(null);
  const details = shallowRef(null);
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

  async function openDetails(accountName, chat) {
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
      if (id === detailsRequest) detailsError.value = cause.message || membershipDetailsText.invalid;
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

  async function load(accountName, category, beforeId, refresh = false, limit = groupPages.regular, filters = {}) {
    const id = ++requestId;
    const query = { accountName, beforeId, limit };
    const result = category === 'joined'
      ? await api.listSessionMemberships({ ...query, refresh, ...filters })
      : await api.listSessionTargets({ ...query, category });
    if (id !== requestId) return;
    if (snapshotUserId.value !== (result.snapshotUserId ?? '')) closeDetails();
    snapshotUserId.value = result.snapshotUserId ?? '';
    if (selectedChat.value) {
      const updated = result.memberships?.find(chat => chat.chatId === selectedChat.value.chatId);
      if (updated) selectedChat.value = updated;
    }
    page.value = result;
    return result;
  }

  return { page, snapshotUserId, selectedChat, details, detailsLoading, detailsError,
    reset, resetPage, load, closeDetails, openDetails };
});
