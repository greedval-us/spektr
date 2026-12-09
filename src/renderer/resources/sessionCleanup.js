export const cleanupErrors = {
  status: 'Не удалось проверить состояние очистки.',
  preview: 'Не удалось получить список диалогов.',
};

export const cleanupTitles = {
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
  owned: count => 'Сообщества, которыми вы владеете, будут пропущены (' + count + ').',
  confirmation: 'Аккаунт выйдет из групп и каналов. Личная переписка и сообщения в «Избранном» будут удалены только у вас. Отменить очистку нельзя.',
  empty: 'Диалогов для очистки нет.',
  disableJoins: 'Автоматическое вступление будет выключено.',
  enterName: 'Для подтверждения введите',
  processed: 'Обработано диалогов',
  running: (done, total) => 'Обработано ' + done + ' из ' + total + '. Очистка продолжится, если закрыть это окно.',
  removed: 'Очищено',
  skipped: 'Пропущено',
  failed: 'С ошибкой',
  remaining: count => 'Осталось диалогов в Telegram — ' + count + '.',
  unresolved: count => 'Вступления с неизвестным результатом — ' + count + '.',
  retryAfter: seconds => 'Telegram просит подождать ' + seconds + ' с.',
  checkingStatus: 'Проверяем состояние очистки…',
  checkingDialogs: 'Проверяем диалоги…',
  checkStatus: 'Проверить состояние',
  preview: 'Посмотреть диалоги',
};
