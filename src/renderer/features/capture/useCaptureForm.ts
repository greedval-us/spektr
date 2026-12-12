import { computed, ref } from 'vue';
import type { Selection } from '../../api/types.ts';
import { useCaptureDraft, type CaptureObserver } from './useCaptureDraft.ts';
import { captureRequest } from './captureSettings.ts';
import { DesktopError, useCaptureApi } from '../../api/desktop.ts';
import { captureText as text } from '../../resources/capture.js';
import { useCaptureScenarios } from './useCaptureScenarios.ts';

export function useCaptureForm(selection: Selection, observer: CaptureObserver & { onApplied: (count: number) => void }) {
  const api = useCaptureApi();
  const { active, review: chatReview, error, mode, scenarioId, initial, changes, chats, read, currentSelection, refresh } =
    useCaptureDraft(selection, observer);
  const submitError = ref('');
  const applying = ref(false);
  const scenarios = useCaptureScenarios(scenarioId, initial, chats, applying);
  const review = computed(() => {
    const scenario = changes.value.scenarioId && scenarios.selected.value;
    if (!scenario || scenario.version === scenarios.reviewedVersion.value) return chatReview.value;
    return [chatReview.value, text.scenarioChanged].filter(Boolean).join(' ');
  });
  const canApply = computed(() => !!chats.value?.length && !review.value && !scenarios.busy.value &&
    !scenarios.missing.value && !scenarios.editing.value && !scenarios.confirming.value && Object.keys(changes.value).length > 0);

  function acknowledge() {
    scenarios.acceptVersion();
    chatReview.value = submitError.value = '';
  }

  async function apply() {
    if (!active() || !canApply.value || applying.value) return;
    const version = changes.value.scenarioId && scenarios.reviewedVersion.value;
    if (changes.value.scenarioId && !version) {
      submitError.value = text.outdated;
      return;
    }
    submitError.value = '';
    applying.value = true;
    try {
      await refresh(async () => {
        await read();
        if (!active() || !canApply.value || !chats.value) return;
        const request = currentSelection();
        try {
          await api.setChatCapture(captureRequest(request, chats.value, changes.value, version));
        } catch (cause) {
          if (!active()) return;
          submitError.value = cause instanceof Error && cause.message || text.failure;
          // Preserve the conservative read for older bridges. Never replay a write.
          if (cause instanceof DesktopError && !cause.needsWriteCheck) return;
          await Promise.all([read(), version && scenarios.reload()]);
          return;
        }
        if (active()) observer.onApplied(request.chatIds.length);
      });
    } finally {
      applying.value = false;
    }
  }

  return { chats, mode, scenarioId, initial, scenarios, review, error, submitError, applying, canApply,
    acknowledge, retry: () => refresh(), apply };
}
