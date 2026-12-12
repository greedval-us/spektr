import { onScopeDispose, shallowRef } from 'vue';
import type { loginFields } from '../../resources/sessions.js';
import type { ConnectedSession, LoginApi } from '../../api/types.ts';

export function useSessionLogin(api: LoginApi, onConnected: (account: ConnectedSession) => void, onCancel: () => void) {
  const name = shallowRef('');
  const phone = shallowRef('');
  const challenge = shallowRef<'' | keyof typeof loginFields>('');
  const answer = shallowRef('');
  const busy = shallowRef(false);
  const cancelling = shallowRef(false);
  const error = shallowRef('');
  let active = false;
  let attempt = 0;

  async function advance() {
    if (busy.value || cancelling.value) return;
    const current = ++attempt;
    busy.value = true;
    active = true;
    error.value = '';
    try {
      const reply = challenge.value
        ? api.answerLogin({ value: answer.value })
        : api.startLogin({ accountName: name.value, phoneNumber: phone.value });
      answer.value = '';
      const step = await reply;
      if (attempt !== current) return;
      if (step.connected) {
        active = false;
        onConnected(step.connected);
        return;
      }
      challenge.value = step.challenge.kind;
      busy.value = false;
      return true;
    } catch (cause) {
      if (attempt !== current) return;
      // An invalid answer can be rejected before it reaches the open login stream.
      active = false;
      await api.cancelLogin().catch(() => {});
      if (attempt !== current) return;
      challenge.value = '';
      error.value = cause instanceof Error ? cause.message : String(cause);
    } finally {
      if (attempt === current) busy.value = false;
    }
  }

  async function cancel() {
    if (cancelling.value) return;
    const current = ++attempt;
    cancelling.value = true;
    try {
      if (active) await api.cancelLogin();
      active = false;
      if (current === attempt) onCancel();
    } catch (cause) {
      if (current !== attempt) return;
      error.value = cause instanceof Error ? cause.message : String(cause);
      busy.value = false;
    } finally {
      cancelling.value = false;
    }
  }

  onScopeDispose(() => {
    ++attempt;
    if (active && !cancelling.value) api.cancelLogin().catch(() => {});
  });
  return { name, phone, challenge, answer, busy, cancelling, error, advance, cancel };
}
