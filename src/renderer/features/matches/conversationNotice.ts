import { DesktopError } from '../../api/telegram.ts';
import type { MatchLinkKind } from '../../api/types.ts';

export type MatchLinkTarget = MatchLinkKind | 'message';

export function conversationNotice(error: unknown, link?: MatchLinkTarget) {
  switch (error instanceof DesktopError ? error.code : undefined) {
    case 'NOT_FOUND':
      if (link === 'comment') return 'Комментарий или исходный пост не найден. Возможно, обсуждение закрыто.';
      if (link === 'post') return 'Пост не найден. Возможно, его удалили.';
      return 'Сообщение не найдено. Возможно, его удалили.';
    case 'PERMISSION_DENIED': return 'Чат недоступен. Возможно, канал или группу удалили либо у сессии нет доступа.';
    case 'FAILED_PRECONDITION': return 'Проверьте подключение сессии Telegram и повторите попытку.';
    case 'RESOURCE_EXHAUSTED': return 'Слишком много запросов. Повторите попытку позже.';
    case 'UNIMPLEMENTED': return 'Для этой операции нужно обновить Spektr Server.';
    default: return link ? 'Не удалось проверить ссылку. Повторите попытку позже.'
      : 'Не удалось загрузить переписку. Проверьте соединение и повторите попытку.';
  }
}
