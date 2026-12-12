export const pages = {
  sessions: { id: 'workspace', label: 'Сессии Telegram', returnLabel: 'К сессиям' },
  groups: { id: 'groups', label: 'Группы и каналы', returnLabel: 'К группам и каналам' },
  rules: { id: 'rules', label: 'Слова и ID', returnLabel: 'К словам и ID' },
  matches: { id: 'matches', label: 'Совпадения', returnLabel: 'К совпадениям' },
  settings: { id: 'settings', label: 'Настройки' },
};

export const settingsTabs = {
  general: { id: 'general', label: 'Общие' },
  server: { id: 'server', label: 'Сервер' },
};

export const serverIndicator = {
  online: 'Подключено', offline: 'Нет подключения', failed: 'Ошибка связи',
  approval: 'Ждём подтверждения', connecting: 'Подключение…', settings: 'Настройки сервера',
};
