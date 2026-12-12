import { DesktopError, useCaptureApi } from '../api/desktop.ts';
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { captureText as text } from '../resources/capture.js';
import { captureChanges, captureDefaults, captureRequest, captureSnapshot } from './captureSettings.js';
import { createPagePolling } from './pagePolling.js';
import { useCaptureScenarios } from './useCaptureScenarios.js';

export function useCaptureForm(selection, { isCurrent, onUpdate, onApplied }) {
  const api = useCaptureApi();
  const chats = shallowRef(null);
  const mode = ref('');
  const scenarioId = ref('');
  const initial = computed(() => chats.value?.length ? captureDefaults(chats.value) : {});
  const changes = computed(() => chats.value?.length ? captureChanges(initial.value, mode.value, scenarioId.value) : {});
  const review = ref('');
  const error = ref('');
  const submitError = ref('');
  const applying = ref(false);
  const scenarios = useCaptureScenarios(scenarioId, initial, chats, applying);
  const canApply = computed(() => !!chats.value?.length && !review.value && !scenarios.busy.value &&
    !scenarios.missing.value && !scenarios.editing.value && !scenarios.confirming.value && Object.keys(changes.value).length > 0);
  let disposed = false;
  let request = selection;
  const active = () => !disposed && isCurrent(selection);

  async function read() {
    if (!active()) return;
    const { memberships } = await api.getChatCapture(request);
    if (!active()) return;
    const { chats: current, removed, changed } = captureSnapshot(request.chatIds, memberships, chats.value);
    const draft = changes.value;
    chats.value = current;
    error.value = '';
    if (removed) {
      request = { ...request, chatIds: current.map(chat => chat.chatId) };
      review.value = current.length ? text.departed(selection.chatIds.length - current.length) : text.noneLeft;
    } else if (changed && !review.value) {
      review.value = text.changed;
    }
    if (!current.length) polling.stop();
    else {
      // Keep edited fields and rebase the others on the latest per-chat settings.
      if (draft.paused === undefined) mode.value = initial.value.mode;
      if (draft.scenarioId === undefined) scenarioId.value = initial.value.scenarioId;
    }
    onUpdate(current);
  }

  const polling = createPagePolling(read, cause => { error.value = cause.message || text.failure; });
  polling.refresh();
  onScopeDispose(() => { disposed = true; polling.stop(); });

  async function apply() {
    if (!active() || !canApply.value || applying.value) return;
    // Pin the displayed version before any asynchronous preflight or catalog refresh.
    const version = changes.value.scenarioId && scenarios.selected.value?.version;
    if (changes.value.scenarioId && !version) {
      submitError.value = text.outdated;
      return;
    }
    submitError.value = '';
    applying.value = true;
    try {
      await polling.refresh(async () => {
        await read();
        if (!active() || !canApply.value) return;
        try {
          await api.setChatCapture(captureRequest(request, chats.value, changes.value, version));
        } catch (cause) {
          if (!active()) return;
          submitError.value = cause.message || text.failure;
          // Preserve the conservative read for older bridges. Never replay a write.
          if (cause instanceof DesktopError && !cause.needsWriteCheck) return;
          await Promise.all([read(), version && scenarios.reload()]);
          if (active() && version && scenarios.selected.value?.version !== version && !review.value) {
            review.value = text.scenarioChanged;
          }
          return;
        }
        if (active()) onApplied(request.chatIds.length);
      });
    } finally {
      applying.value = false;
    }
  }

  return { chats, mode, scenarioId, initial, scenarios, review, error, submitError, applying, canApply,
    acknowledge: () => { review.value = submitError.value = ''; }, retry: () => polling.refresh(), apply };
}
