import { onScopeDispose, ref } from 'vue';
import type { MatchesApi, MatchLinkKind } from '../../api/types.ts';
import { matchesText } from '../../resources/matches.js';
import { conversationNotice } from './conversationNotice.ts';

type LinkApi = Pick<MatchesApi, 'resolveMatchLink' | 'openTelegramLink'>;

export function useMatchLink(api: LinkApi, id: string) {
  const pending = ref<MatchLinkKind>();
  const error = ref('');
  let disposed = false;
  onScopeDispose(() => { disposed = true; });

  async function open(kind: MatchLinkKind) {
    if (pending.value || disposed) return;
    pending.value = kind;
    error.value = '';
    try {
      const { url } = await api.resolveMatchLink({ id, kind });
      // The user may have dismissed the dialog while Telegram was responding.
      if (disposed) return;
      await api.openTelegramLink(url).catch(() => { error.value = matchesText.openFailed; });
    } catch (cause) {
      error.value = conversationNotice(cause, kind);
    } finally {
      pending.value = undefined;
    }
  }

  return { pending, error, open };
}
