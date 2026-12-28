import { onScopeDispose, ref } from 'vue';
import type { MatchesApi } from '../../api/types.ts';
import { matchesText } from '../../resources/matches.js';
import { conversationNotice, type MatchLinkTarget } from './conversationNotice.ts';

type LinkApi = Pick<MatchesApi, 'resolveMatchLink' | 'openTelegramLink'>;

export function useMatchLink(api: LinkApi, id: string) {
  const pending = ref<MatchLinkTarget>();
  const error = ref('');
  let disposed = false;
  onScopeDispose(() => { disposed = true; });

  async function open(target: MatchLinkTarget) {
    if (pending.value || disposed) return;
    pending.value = target;
    error.value = '';
    try {
      // The existing RPC calls every primary permalink a post.
      const { url } = await api.resolveMatchLink({ id, kind: target === 'message' ? 'post' : target });
      // The user may have dismissed the dialog while Telegram was responding.
      if (disposed) return;
      await api.openTelegramLink(url).catch(() => { error.value = matchesText.openFailed; });
    } catch (cause) {
      error.value = conversationNotice(cause, target);
    } finally {
      pending.value = undefined;
    }
  }

  return { pending, error, open };
}
