/** @import { MembershipPage, SessionsApi } from '../api/types.ts' */
export const membershipTabs = [
  { id: 'joined', label: 'Вступила' },
  { id: 'waiting', label: 'Ожидают вступления' },
];

/** @param {string} accountName */
export const connectedNotice = accountName => 'Сессия «' + accountName + '» подключена.';

export const deleteSessionText = {
  action: 'Удалить',
  /** @param {string} name */
  title: name => 'Удалить сессию «' + name + '»?',
  effect: 'Сервер распределит её группы и каналы между сессиями с автовступлением. Если доступных сессий нет, вступления останутся в очереди.',
  active: 'Сессия подключена. Удалить можно только неактивную сессию.',
  missing: 'Этой сессии уже нет в списке.',
  changed: 'Сессия изменилась. Откройте подтверждение удаления заново.',
  updateServer: 'Обновите Spektr Server для безопасного удаления сессий.',
  pending: 'Удаляем…',
  invalidResult: 'Не удалось подтвердить удаление. Обновите список сессий.',
  /** @param {Awaited<ReturnType<SessionsApi['deleteSession']>>} result */
  completed({ accountName, queuedCount, coveredCount, needsInviteCount }) {
    const messages = ['Сессия «' + accountName + '» удалена.'];
    if (queuedCount) messages.push('Передано в очередь — ' + queuedCount + '.');
    if (coveredCount) messages.push('Уже в других сессиях — ' + coveredCount + '.');
    if (needsInviteCount) messages.push('Нужна ссылка-приглашение — ' + needsInviteCount + '.');
    return messages.join(' ');
  },
};

/** @param {MembershipPage} page */
export function membershipSyncMessage(page) {
  switch (page?.syncState) {
    case 'syncing': return 'Обновляем список…';
    case 'offline': return page.syncedAt ? 'Сессия отключена. Показан сохранённый список.'
      : 'Подключите сессию, чтобы увидеть её группы и каналы.';
    case 'error': return page.syncedAt ? 'Не удалось обновить список. Показаны последние данные.'
      : 'Не удалось загрузить список. Попробуйте ещё раз.';
    default: return '';
  }
}

export const loginFields = /** @type {const} */ ({
  PHONE_CODE: { label: 'Код из Telegram', type: 'text', mode: 'numeric', autocomplete: 'one-time-code' },
  PASSWORD: { label: 'Пароль двухэтапной проверки', type: 'password', mode: 'text', autocomplete: 'current-password' },
  EMAIL_ADDRESS: { label: 'Электронная почта', type: 'email', mode: 'email', autocomplete: 'email' },
  EMAIL_CODE: { label: 'Код из письма', type: 'text', mode: 'numeric', autocomplete: 'one-time-code' },
});

export const sessionText = {
  manage: 'Управление сессиями',
  list: 'Список сессий',
  search: 'Найти сессию',
  filter: 'Фильтр активности',
  filters: { all: 'Все', active: 'Активные', inactive: 'Неактивные' },
  noResults: 'Подходящих сессий нет.',
  reset: 'Сбросить фильтры',
  newSession: 'Новая сессия',
  connected: 'Активна',
  disconnected: 'Неактивна',
  countUnknown: 'Ещё нет данных',
  cleanupShort: 'Очистить',
  joinAutomatically: 'Вступать автоматически',
  changed: 'Не удалось подтвердить аккаунт Telegram. Обновите список сессий.',
  connect: 'Подключить',
  empty: 'Пока нет сессий.',
  loading: 'Загружаем сессии…',
};

export const loginText = {
  title: 'Вход в Telegram',
  name: 'Название сессии',
  nameExample: 'Например, work',
  nameHint: 'Начните со строчной латинской буквы или цифры. Допустимы дефис и подчёркивание. Имена устройств Windows (con, aux, com1 и другие) заняты.',
  phone: 'Номер телефона',
  phoneExample: '+7…',
  phoneHint: 'Введите номер с плюсом и кодом страны',
  busy: 'Подождите…',
  confirm: 'Подтвердить',
  continue: 'Продолжить',
};

export const membershipText = {
  status: 'Статус вступления',
  updated: 'Обновлено',
  channel: 'Канал',
  group: 'Группа',
  joinedEmpty: 'В этой сессии пока нет групп и каналов.',
  waitingEmpty: 'Очередь этой сессии пуста.',
  loading: 'Загружаем список…',
  pages: 'Страницы списка',
  previous: 'Назад',
  next: 'Далее',
};

export const membershipDetailsText = {
  back: 'К списку',
  public: 'Публичный',
  private: 'Приватный',
  username: 'Имя в Telegram',
  link: 'Публичная ссылка',
  id: 'ID в Telegram',
  participants: 'Участники',
  role: 'Роль сессии',
  roles: { owner: 'Владелец', admin: 'Администратор', member: 'Участник' },
  access: 'Доступ',
  description: 'Описание',
  noDescription: 'Без описания',
  unavailable: 'Нет данных',
  forum: 'Форум',
  verified: 'Подтверждение Telegram',
  yes: 'Да',
  no: 'Нет',
  source: { live: 'Данные Telegram', cached: 'Сохранённые данные' },
  loading: 'Загружаем сведения…',
  retry: 'Повторить',
  invalid: 'Не удалось проверить сведения об этой группе.',
};

/** @param {string} username */
export function publicChatLink(username) {
  return 'https://t.me/' + encodeURIComponent(username);
}

const syncDateTime = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' });

/** @param {string} value */
export function formatSyncedAt(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? date.toString() : syncDateTime.format(date);
}
