import type { Observation } from '../../api/types.ts';

// Both posts and messages in supergroups can have the same Telegram link format.
export function matchType({ kind, chatKind }: Pick<Observation, 'kind' | 'chatKind'>) {
  if (kind === 'comment') return 'comment';
  if (chatKind === 'channel') return 'post';
  if (chatKind === 'group' || chatKind === 'supergroup' || chatKind === 'user') return 'chatMessage';
  return 'message';
}
