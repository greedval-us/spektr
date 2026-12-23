import { targetListStatus as targetStatus } from '../../shared/contracts/targets.js';
import { targetImportLimits } from '../../shared/config/targetImport.js';
import { TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { lookup } from './lookup.ts';

/** @typedef {Awaited<ReturnType<import('../api/types.ts').TargetsApi['addTargets']>>} TargetImport */

const targetStatuses = {
  [targetStatus.pending]: 'В очереди',
  [targetStatus.assigned]: 'Назначена сессия',
  [targetStatus.joining]: 'Вступление начато',
  [targetStatus.awaitingApproval]: 'Заявка ожидает одобрения',
  [targetStatus.membershipMissing]: 'Участие не подтверждено',
  [targetStatus.joined]: 'Сессия вступила',
  [targetStatus.left]: 'Сессия вышла',
  [targetStatus.alreadyMember]: 'Уже состоит',
  [targetStatus.failed]: 'Не удалось вступить',
  [targetStatus.needsInvite]: 'Нужна ссылка-приглашение',
  [targetStatus.removing]: 'Ожидает удаления',
  [targetStatus.removeFailed]: 'Не удалось удалить',
};

/** @param {string} status */
export const targetStatusLabel = status => lookup(targetStatuses, status) ?? 'Статус неизвестен';

const failureReasons = {
  invalid_link: 'Ссылка недействительна',
  expired_invite: 'Срок приглашения истёк или ссылка отозвана',
  payment_required: 'Для вступления нужна платная подписка в Telegram',
  group_full: 'В группе достигнут лимит участников',
  not_a_group: 'Ссылка ведёт не на группу или канал',
  session_unauthorized: 'Нужно снова авторизовать сессию в Telegram',
  account_frozen: 'Telegram ограничил действия аккаунта',
  restricted: 'Доступ ограничен',
  capacity: 'Достигнут лимит участников или подписок',
  telegram_wait: 'Временная пауза Telegram',
  temporary: 'Временный сбой',
  failed: 'Попытка завершилась ошибкой',
};

const removalFailureReasons = {
  owner: 'Для выхода передайте права владельца в Telegram',
  restricted: 'Telegram запретил выход',
  identity_conflict: 'Изменился аккаунт сессии',
  failed: 'Сессии не удалось выйти из чата',
};

/** @param {string | undefined} reason @param {string} status */
export function targetFailureLabel(reason, status) {
  const labels = status === targetStatus.removeFailed ? removalFailureReasons : failureReasons;
  return lookup(labels, reason) ?? '';
}

export const queueText = {
  add: 'Добавить',
  search: 'Название, ссылка, сессия или ID',
  noMatches: 'Ничего не найдено.',
  resetSearch: 'Сбросить фильтры',
  allStatuses: 'Все статусы',
  select: 'Выбрать',
  selectPage: 'Выбрать страницу',
  clear: 'Снять выбор',
  selected: 'Выбрано',
  confirmBulk: 'Удалить выбранные группы и каналы?',
  bulkWarning: 'Сервер отменит задания и выполнит выход из групп и каналов для назначенных сессий. В список входят выбранные записи со всех страниц.',
  accepted: 'Принято',
  failed: 'Ошибок',
  progress: 'Обработано',
  title: 'Очередь групп и каналов',
  empty: 'Очередь пуста.',
  loading: 'Загружаем очередь…',
  checking: 'Проверяем подключение…',
  participationHint: 'Автовступление выключено.',
  refreshError: 'Не удалось обновить очередь. Повторим попытку автоматически.',
  session: 'Сессия',
  addInvite: 'Добавить ссылку',
  /** @param {string} id */
  chatId: id => 'ID в Telegram · ' + id,
  /** @param {number} number */
  page: number => 'Страница ' + number,
  navigation: 'Страницы очереди',
  previous: 'Назад',
  next: 'Далее',
  retry: 'Повторить',
  groupInfo: 'Группа или канал',
  status: 'Статус',
  reason: 'Причина',
  attemptCount: 'Число попыток',
  retryLeave: 'Повторить удаление',
  remove: 'Удалить',
  leave: 'Выйти',
  /** @param {string} action @param {string} name */
  actionFor: (action, name) => action + ' · ' + name,
  /** @param {number} count */
  attempts: count => 'Попыток — ' + count,
  nextAttempt: 'Следующая попытка',
  nextCheck: 'Следующая проверка',
  checkIssue: 'Ошибка проверки',
  /** @param {number} count */
  checkFailures: count => 'Ошибок проверки — ' + count,
  checkCount: 'Ошибок проверки',
  approvalHint: 'Заявка отправлена. Сервер проверит, одобрил ли её администратор.',
  invalidResult: 'Не удалось проверить результат. Обновите список.',
  /** @param {string} name */
  confirmTitle: name => 'Удалить «' + name + '»?',
  /** @param {string} name @param {string} account @param {string} userId */
  confirmLeave: (name, account, userId) => `Выйти из «${name}» в сессии «${account}» (ID ${userId})?`,
  missingIdentity: 'Сервер не передал ID аккаунта. Обновите Spektr Server и заново откройте список групп.',
  cancelTarget: 'Сервер уберёт запись из очереди и отменит новые попытки вступления.',
  /** @param {string} account */
  cancelAndLeave: account => 'Сервер уберёт запись из очереди. Если сессия «' + account + '» состоит в этом чате, она выйдет из него.',
  leaveEffect: 'Сервер выполнит выход, когда сессия будет подключена. Ход удаления можно посмотреть в очереди.',
  removed: 'Запись удалена.',
  removing: 'Удаление запланировано. Статус можно посмотреть в очереди.',
  remove_failed: 'Не удалось выйти из чата. Проверьте права сессии и повторите удаление в очереди.',
  retryAccepted: 'Запрос на повторное вступление принят.',
  retryScheduled: 'Ожидает повтора',
  owner: 'Для выхода передайте права владельца в Telegram.',
};

export const importText = {
  title: 'Ссылки на группы и каналы',
  hint: 'По одной ссылке, @имени или хешу приглашения на строку. Уже добавленные ссылки пропустим.',
  unique: 'Уникальных строк',
  repeats: 'Повторов',
  clean: 'Убрать повторы',
  example: '@group_name\nhttps://t.me/+AbCdEf_12345\n+AbCdEf_67890',
  submitting: 'Добавляем…',
  submit: 'Добавить в очередь',
  showQueue: 'Перейти в очередь',
  tooLarge: `Разделите список на части до ${targetImportLimits.maxLines.toLocaleString('ru-RU')} строк и ${targetImportLimits.maxCodeUnits.toLocaleString('ru-RU')} знаков каждая. Список остался в поле ввода.`,
  /** @param {TargetImport} result */
  summary({ accepted, duplicates, remaining }) {
    const parts = ['Принято — ' + accepted + '.'];
    if (duplicates) parts.push('Повторы — ' + duplicates + '.');
    if (remaining.length) parts.push('Осталось — ' + remaining.length + '.');
    return parts.join(' ');
  },
  /** @param {number} count */
  failures: count => 'Строки с ошибками (' + count + ')',
  failurePages: 'Страницы ошибок импорта',
  /** @param {TargetImport['failures'][number]} failure */
  failure({ line, reference, message }) {
    const max = TELEGRAM_LIMIT.targetReferenceCodeUnits;
    const preview = reference.length > max ? reference.slice(0, max).toWellFormed() + '…' : reference;
    return 'Строка ' + line + ' — ' + preview + '. ' + message;
  },
};
