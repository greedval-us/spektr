export const appearanceText = {
  title: 'Текст и цвет',
  font: 'Шрифт',
  fontSize: 'Размер текста',
  palette: 'Палитра',
  theme: 'Тема',
  systemThemeHint: 'Системная тема следует за Windows.',
};

export const preferenceErrors = {
  load: 'Не удалось загрузить настройки. Используются стандартные значения.',
  save: 'Не удалось сохранить настройки. Проверьте доступ к папке профиля.',
};

export const connectionText = {
  checkFailed: 'Не удалось проверить подключение.',
  restoreFailed: 'Не удалось восстановить подключение.',
  settingsFailed: 'Не удалось проверить настройки подключения.',
  connecting: 'Подключаемся к серверу…',
  disconnected: 'Сервер не подключён.',
  start: 'Подключите Spektr к серверу',
  hint: 'Укажите адрес сервера в настройках. После подключения вы сможете добавить аккаунт Telegram и настроить сбор сообщений.',
  approve: 'Подтвердите устройство',
  restore: 'Восстановление связи',
  waitingForApproval: 'Ожидаем подтверждения устройства. Код',
  openSettings: 'Настройки подключения',
  chooseServer: 'Подключить сервер',
  retry: 'Повторить',
};

export const serverFormText = {
  title: 'Подключение',
  address: 'IP-адрес сервера',
  port: 'Порт',
  advanced: 'Дополнительно',
  grpcPort: 'Порт gRPC',
  tls: 'Защищённое соединение (TLS)',
  connect: 'Подключиться',
  disconnect: 'Отключиться',
  check: 'Проверить связь',
  connected: 'Подключено',
  approval: 'Подтвердите устройство на сервере. Код',
};

export const serverStatusText = {
  loading: 'Проверяем связь…',
  checking: 'Проверяем связь…',
  disconnecting: 'Отключаемся…',
  unknown: 'Адрес ещё не проверен',
  disconnected: 'Адрес ещё не проверен',
  modified: 'Новый адрес ещё не проверен',
  connected: 'Сервер доступен',
  unreachable: 'Сервер не отвечает. Проверьте адрес и порт.',
  database_unavailable: 'Сервер временно недоступен. Попробуйте позже.',
  invalid_response: 'По этому адресу отвечает другое приложение.',
};
