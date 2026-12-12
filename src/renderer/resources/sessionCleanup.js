import { cleanupReasons } from '../../shared/contracts/transport.js';

export const cleanupMessages = Object.freeze({
  [cleanupReasons.interrupted]: 'Очистка прервана. Проверьте диалоги перед повторной очисткой.',
  [cleanupReasons.remaining]: 'Часть диалогов осталась в аккаунте. Проверьте список.',
  [cleanupReasons.sync]: 'Не удалось обновить список групп и каналов.',
  [cleanupReasons.limited]: 'Telegram ограничил частоту запросов. Повторите очистку позже.',
  [cleanupReasons.unresolved]: 'Остались незавершённые заявки на вступление.',
});

export const cleanupErrors = {
  status: 'Не удалось проверить состояние очистки.',
  preview: 'Не удалось получить список диалогов.',
};

/** @satisfies {Record<Exclude<import('../api/types.ts').CleanupProgress['status'], 'idle'>, string>} */
export const cleanupTitles = {
  queued: 'Очистка в очереди',
  running: 'Идёт очистка',
  succeeded: 'Очистка завершена',
  partial: 'Очистка выполнена частично',
  failed: 'Не удалось завершить очистку',
};

export const cleanupText = {
  title: 'Очистка диалогов',
  action: 'Очистить диалоги',
  groups: 'Группы',
  channels: 'Каналы',
  privateChats: 'Личные диалоги',
  /** @param {number} count */
  owned: count => 'Сообщества, которыми вы владеете, будут пропущены (' + count + ').',
  confirmation: 'Аккаунт выйдет из групп и каналов. Личная переписка и сообщения в «Избранном» будут удалены только у вас. Отменить очистку нельзя.',
  empty: 'Диалогов для очистки нет.',
  disableJoins: 'Автоматическое вступление будет выключено.',
  enterName: 'Для подтверждения введите',
  processed: 'Обработано диалогов',
  queued: 'Задание принято. Очистка начнётся автоматически.',
  /** @param {number} done @param {number} total */
  running: (done, total) => 'Обработано ' + done + ' из ' + total + '. Очистка продолжится, если закрыть это окно.',
  removed: 'Очищено',
  skipped: 'Пропущено',
  failed: 'С ошибкой',
  /** @param {number} count */
  remaining: count => 'Осталось диалогов в Telegram — ' + count + '.',
  /** @param {number} count */
  unresolved: count => 'Вступления с неизвестным результатом — ' + count + '.',
  /** @param {number} seconds */
  retryAfter: seconds => 'Telegram просит подождать ' + seconds + ' с.',
  checkingStatus: 'Проверяем состояние очистки…',
  checkingDialogs: 'Проверяем диалоги…',
  checkStatus: 'Проверить состояние',
  preview: 'Посмотреть диалоги',
};
