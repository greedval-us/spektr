import { lookup } from './lookup.ts';

/** @import { SessionErrorEntry } from '../api/types.ts' */
/** @typedef {readonly [reason: string, action?: string]} Explanation */

export const journalText = {
  title: 'Журнал ошибок',
  load: 'Загружаем записи…',
  empty: 'Для этой сессии пока нет записей об ошибках.',
  failed: 'Не удалось загрузить журнал.',
  more: 'Показать более ранние записи',
  newer: 'Показать более новые записи',
  occurred: 'Время ошибки',
  details: 'Операция и причина',
  retry: 'Повтор',
};

const operationLabels = {
  login: 'Вход в Telegram',
  connect: 'Подключение сессии',
  updates: 'Получение обновлений',
  rpc: 'Запрос к Telegram',
};

const stages = { resolve: 'Поиск чата', read: 'Чтение чата', membership: 'Проверка участия' };

/** @param {SessionErrorEntry} entry */
export function sessionErrorContext({ chatId, stage }) {
  return [chatId && 'ID чата ' + chatId, lookup(stages, stage)].filter(Boolean).join(' · ');
}

const methodLabels = {
  'auth.SendCode': 'Запрос кода входа',
  'auth.SignIn': 'Подтверждение входа',
  'auth.CheckPassword': 'Проверка пароля',
  'account.GetPassword': 'Проверка настроек двухэтапного входа',
  'channels.JoinChannel': 'Вступление в группу или канал',
  'messages.ImportChatInvite': 'Вступление по приглашению',
  'channels.LeaveChannel': 'Выход из группы или канала',
  'messages.DeleteChatUser': 'Выход из группы',
  'messages.DeleteHistory': 'Удаление истории диалога',
  'messages.CheckChatInvite': 'Проверка приглашения',
  'contacts.ResolveUsername': 'Поиск по имени в Telegram',
  'channels.GetParticipant': 'Проверка участия в чате',
  'channels.GetFullChannel': 'Загрузка сведений о канале',
  'messages.GetFullChat': 'Загрузка сведений о группе',
  'messages.GetDialogs': 'Загрузка списка диалогов',
  'messages.GetForumTopics': 'Загрузка тем группы',
  'messages.GetDiscussionMessage': 'Загрузка обсуждения',
  'messages.GetReplies': 'Загрузка комментариев',
  'messages.GetHistory': 'Загрузка истории чата',
  'channels.GetMessages': 'Загрузка сообщений канала',
  'messages.GetMessages': 'Загрузка сообщений',
  'channels.ReadHistory': 'Отметка истории канала прочитанной',
  'messages.ReadHistory': 'Отметка истории чата прочитанной',
  'messages.ReadDiscussion': 'Отметка обсуждения прочитанным',
  'users.GetUsers': 'Проверка аккаунта',
};

// Each optional second label describes the prerequisite for another attempt.
// A wait received with this particular event takes precedence over these labels.
/** @type {Explanation} */
const rateLimit = ['Telegram ограничил частоту запросов.'];
/** @type {Explanation} */
const revoked = ['Сессия потеряла авторизацию в Telegram.', 'После нового входа'];
/** @type {Explanation} */
const network = ['Не удалось связаться с Telegram.', 'После восстановления связи'];
/** @type {Explanation} */
const wrongCode = ['Telegram отклонил код подтверждения.', 'После ввода верного кода'];
/** @type {Explanation} */
const expiredCode = ['Срок действия кода подтверждения истёк.', 'После получения нового кода'];
/** @type {Explanation} */
const invite = ['Приглашение недействительно или отозвано.', 'С действующим приглашением'];
/** @type {Explanation} */
const invalidChat = ['Telegram не распознал указанный чат.', 'После проверки чата'];
/** @type {Record<string, Explanation>} */
const reasons = {
  FLOOD_WAIT: rateLimit, FLOOD_PREMIUM_WAIT: rateLimit, FLOOD_TEST_PHONE_WAIT: rateLimit,
  PHONE_NUMBER_FLOOD: rateLimit, PHONE_PASSWORD_FLOOD: rateLimit,
  FROZEN_METHOD_INVALID: ['Telegram ограничил действия аккаунта.', 'После снятия ограничения'],
  FROZEN_PARTICIPANT_MISSING: ['Ограниченный аккаунт потерял доступ к этому чату.', 'После восстановления доступа'],
  PEER_FLOOD: ['Telegram применил к аккаунту антиспам-ограничение.', 'После снятия ограничения'],
  AUTH_KEY_DUPLICATED: ['Telegram отозвал ключ сессии из-за одновременного использования.', 'После нового входа'],
  AUTH_KEY_INVALID: revoked, AUTH_KEY_UNREGISTERED: revoked, SESSION_REVOKED: revoked, SESSION_EXPIRED: revoked,
  USER_DEACTIVATED: ['Аккаунт Telegram деактивирован.'],
  USER_DEACTIVATED_BAN: ['Telegram заблокировал аккаунт.', 'После снятия блокировки'],
  PHONE_CODE_INVALID: wrongCode, PHONE_CODE_EMPTY: wrongCode, CODE_INVALID: wrongCode,
  PHONE_CODE_EXPIRED: expiredCode, PHONE_HASH_EXPIRED: expiredCode, EMAIL_VERIFY_EXPIRED: expiredCode,
  PASSWORD_HASH_INVALID: ['Неверный пароль двухэтапной проверки.', 'После проверки пароля'],
  PHONE_NUMBER_INVALID: ['Telegram отклонил номер телефона.', 'После проверки номера'],
  PHONE_NUMBER_UNOCCUPIED: ['Этот номер не зарегистрирован в Telegram.', 'С номером зарегистрированного аккаунта'],
  EMAIL_INVALID: ['Telegram отклонил адрес электронной почты.', 'После проверки адреса'],
  EMAIL_NOT_ALLOWED: ['Telegram не принимает этот адрес для входа.', 'С другим адресом электронной почты'],
  PHONE_NUMBER_BANNED: ['Telegram заблокировал номер телефона.', 'После снятия блокировки'],
  API_ID_INVALID: ['Telegram отклонил учётные данные приложения.', 'После проверки настроек API'],
  API_ID_PUBLISHED_FLOOD: ['Telegram ограничил ключ приложения.', 'После проверки настроек API'],
  INVITE_HASH_EXPIRED: invite, INVITE_HASH_INVALID: invite, INVITE_HASH_EMPTY: invite,
  CHANNEL_PRIVATE: ['У аккаунта нет доступа к чату.', 'После получения доступа'],
  USER_BANNED_IN_CHANNEL: ['Telegram ограничил участие аккаунта в этом чате.', 'После снятия ограничения'],
  CHANNELS_TOO_MUCH: ['Достигнут лимит подписок аккаунта.', 'После освобождения места'],
  USER_CHANNELS_TOO_MUCH: ['Достигнут лимит подписок аккаунта.', 'После освобождения места'],
  USERS_TOO_MUCH: ['В чате достигнут лимит участников.', 'Когда в чате освободится место'],
  USERNAME_NOT_OCCUPIED: ['Такое имя в Telegram не найдено.', 'После проверки имени'],
  USERNAME_INVALID: ['Telegram отклонил имя пользователя или чата.', 'После проверки имени'],
  CHANNEL_INVALID: invalidChat, CHAT_INVALID: invalidChat,
  USER_NOT_PARTICIPANT: ['Аккаунт не состоит в чате.'],
  CHANNEL_PUBLIC_GROUP_NA: ['Публичная группа недоступна.'],
  CHAT_FORBIDDEN: ['Доступ к чату запрещён.'],
  STARS_PAYMENT_REQUIRED: ['Для этой операции Telegram требует оплату в звёздах.'],
  CHANNEL_MONOFORUM_UNSUPPORTED: ['Telegram не поддерживает эту операцию для выбранного типа чата.'],
  ECONNRESET: network, ECONNREFUSED: network, ETIMEDOUT: network, EAI_AGAIN: network, ENOTFOUND: network,
  TIMEOUT: ['Истекло время ожидания ответа.'],
  UNAVAILABLE: ['Соединение с Telegram или выполнение запроса прервалось.'],
};

/** @param {string} code */
export function telegramErrorLabel(code) {
  return lookup(reasons, code)?.[0];
}

/** @param {SessionErrorEntry} entry @param {number} now */
export function describeSessionError(entry, now) {
  const method = entry.method;
  const operation = lookup(methodLabels, method) || method || lookup(operationLabels, entry.operation) || operationLabels.rpc;
  const [reason, action] = lookup(reasons, entry.reason) ?? fallbackReason(entry.rpcCode);
  const deadline = Date.parse(entry.retryAt);
  if (Number.isFinite(deadline)) {
    const pending = deadline > now;
    return { operation, reason, retry: { kind: pending ? 'wait' : 'elapsed', label: pending ? 'Не раньше' : 'Пауза истекла' } };
  }
  return { operation, reason, retry: action ? { kind: 'action', label: action } : { kind: 'unknown', label: 'Срок не указан' } };
}

/** @param {number | undefined} rpcCode @returns {Explanation} */
function fallbackReason(rpcCode) {
  if (rpcCode === 401) return ['Telegram отклонил авторизацию сессии.'];
  if (rpcCode === 403) return ['У аккаунта нет прав на эту операцию.'];
  if (rpcCode === 420 || rpcCode === 429) return rateLimit;
  if (rpcCode !== undefined && rpcCode >= 500) return ['На стороне Telegram произошла ошибка.'];
  return ['Telegram вернул ошибку операции.'];
}

const date = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** @param {string} value */
export function journalDateTime(value) {
  const stamp = Date.parse(value);
  return Number.isFinite(stamp) ? { day: date.format(stamp), time: time.format(stamp) } : null;
}
