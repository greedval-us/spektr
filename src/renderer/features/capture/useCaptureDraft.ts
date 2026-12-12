import type { Membership, Selection } from '../../api/types.ts';
import { useCaptureApi } from '../../api/desktop.ts';
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { captureText as text } from '../../resources/capture.js';
import { captureChanges, captureDefaults, captureSnapshot } from './captureSettings.ts';
import { createPagePolling } from '../../shared/pagePolling.ts';

export type CaptureObserver = {
  isCurrent: (selection: Selection) => boolean;
  onUpdate: (rows: Membership[]) => void;
};

export function useCaptureDraft(selection: Selection, { isCurrent, onUpdate }: CaptureObserver) {
  const api = useCaptureApi();
  const chats = shallowRef<Membership[] | null>(null);
  const mode = ref('');
  const scenarioId = ref('');
  const initial = computed(() => captureDefaults(chats.value ?? []));
  const changes = computed<ReturnType<typeof captureChanges>>(() => chats.value?.length ? captureChanges(initial.value, mode.value, scenarioId.value) : {});
  const review = ref('');
  const error = ref('');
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
  void polling.refresh();
  onScopeDispose(() => { disposed = true; polling.stop(); });

  return { active, review, error, mode, scenarioId, initial, changes, chats, read,
    currentSelection: () => request, refresh: polling.refresh };
}
