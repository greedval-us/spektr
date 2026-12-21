import type { ConversationMessage, Observation } from '../../api/types.ts';

export type AuthorProfile = Pick<ConversationMessage,
  'sender' | 'senderId' | 'senderKind' | 'username' | 'verified' | 'signature' | 'avatarKey'> & {
    id: number | string; date: number;
  };

export function authorKind(kind: string) {
  switch (kind) {
    case 'channel': return 'Канал';
    case 'supergroup':
    case 'group': return 'Группа';
    case 'channel_or_supergroup': return 'Канал или группа';
    case 'bot': return 'Бот';
    case 'user': return 'Пользователь';
    default: return 'Автор не указан';
  }
}

export function matchAuthor(item: Observation): AuthorProfile {
  const { author } = item;
  const senderId = author?.senderId || item.avatarSender || item.senderId;
  const username = author?.username || '';
  return {
    senderId, username, sender: item.sender || username || senderId || '—',
    senderKind: author?.senderKind || (item.senderId ? 'user' : ''),
    avatarKey: item.avatarSender ? item.avatarSender + '/0' : '',
    signature: author?.signature || '', verified: !!author?.verified,
    id: author?.messageId || '', date: Date.parse(item.sentAt) / 1000,
  };
}
