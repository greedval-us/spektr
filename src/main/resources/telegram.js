import grpc from '@grpc/grpc-js';

export const telegramMessages = Object.freeze({
  invalidField: 'Проверьте введённые данные.',
  invalidChatId: 'Не удалось определить группу или канал.',
  invalidPageSize: 'Недопустимый размер страницы.',
  missingParticipation: 'Укажите, принимает ли сессия задания.',
  cannotSetParticipation: 'Не удалось изменить настройку автовступления. Обновите список сессий и попробуйте ещё раз.',
  cannotDeleteSession: 'Сессия активна или ещё выполняет операцию. Обновите список сессий.',
  loginActive: 'Завершите текущий вход или отмените его.',
  restartLogin: 'Начните вход в сессию заново.',
  missingCategory: 'Выберите категорию групп и каналов.',
  invalidRefresh: 'Проверьте параметры обновления списка.',
  missingTargets: 'Введите список ссылок.',
  invalidReference: 'Проверьте ссылку, @имя или хеш приглашения.',
  invalidPostLink: 'Ссылка на сообщение Telegram недействительна.',
  openLinkFailed: 'Не удалось открыть ссылку Telegram в системе.',
  importFailed: 'Не удалось отправить список на сервер.',
  invalidLoginOrder: 'Сервер нарушил порядок шагов входа.',
  unknownLoginStep: 'Сервер вернул неизвестный шаг входа.',
  incompleteLogin: 'Сервер завершил вход до подключения сессии.',
  waitLoginStep: 'Дождитесь следующего шага входа.',
  rpcFailed: 'Служба Telegram не смогла выполнить операцию.',
  requestFailed: 'Не удалось выполнить запрос к службе Telegram.',
});

export const participationMessages = Object.freeze({
  cleanup_running: 'Сейчас идёт очистка диалогов. Дождитесь её завершения и включите автовступление.',
  session_offline: 'Сессия отключена. Подключите её и повторите попытку.',
  identity_conflict: 'Имя сессии или аккаунт Telegram уже заняты. Проверьте, под каким именем сохранён аккаунт.',
  session_busy: 'Сессия выполняет другую операцию. Попробуйте ещё раз после её завершения.',
  telegram_wait: 'Telegram временно ограничил вступления для этого аккаунта. Попробуйте позже.',
});

export const targetActionMessages = Object.freeze({
  deleteTarget: {
    [grpc.status.FAILED_PRECONDITION]: 'Сервер не смог подтвердить аккаунт для выхода. Проверьте сессию и обновите её список групп.',
    [grpc.status.NOT_FOUND]: 'Группа уже исчезла из списка сессии. Обновите список.',
    [grpc.status.ABORTED]: 'Состояние очереди изменилось или операция ещё выполняется. Обновите список и повторите удаление.',
  },
  retryTarget: {
    [grpc.status.FAILED_PRECONDITION]: 'Статус группы изменился. Повтор доступен для вступлений, завершившихся ошибкой.',
    [grpc.status.NOT_FOUND]: 'Этой записи больше нет в очереди.',
  },
});

export const rpcMessages = Object.freeze({
  [grpc.status.UNAUTHENTICATED]: 'Сервер отклонил данные авторизации. Проверьте токен или данные входа.',
  [grpc.status.PERMISSION_DENIED]: 'Недостаточно прав для этой операции.',
  [grpc.status.INVALID_ARGUMENT]: telegramMessages.invalidField,
  [grpc.status.ALREADY_EXISTS]: 'Такая запись уже существует.',
  [grpc.status.NOT_FOUND]: 'Сервер не нашёл запись.',
  [grpc.status.FAILED_PRECONDITION]: 'Операция недоступна в текущем состоянии сессии или канала.',
  [grpc.status.RESOURCE_EXHAUSTED]: 'Достигнут лимит запросов. Повторите попытку позже.',
  [grpc.status.UNIMPLEMENTED]: 'Обновите Spektr Server до версии с поддержкой этой операции.',
  [grpc.status.UNAVAILABLE]: 'Не удалось связаться со службой Telegram. Проверьте адрес, порт и настройки TLS.',
  [grpc.status.CANCELLED]: 'Операция отменена.',
  [grpc.status.ABORTED]: 'Операция прервана. Обновите список и повторите попытку.',
  [grpc.status.DEADLINE_EXCEEDED]: 'Время ожидания ответа истекло.',
});
