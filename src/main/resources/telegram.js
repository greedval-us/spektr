import grpc from '@grpc/grpc-js';

export const telegramMessages = Object.freeze({
  queueFilters: 'Обновите сервер для поиска и фильтрации очереди.',
  invalidField: 'Проверьте введённые данные.',
  invalidChatId: 'Не удалось определить группу или канал.',
  invalidPageSize: 'Недопустимый размер страницы.',
  invalidResponse: 'Сервер вернул некорректные данные. Обновите страницу и повторите попытку.',
  invalidErrorPage: 'Сервер вернул некорректные данные журнала ошибок.',
  missingParticipation: 'Укажите, принимает ли сессия задания.',
  cannotSetParticipation: 'Не удалось изменить настройку автовступления. Обновите список сессий и попробуйте ещё раз.',
  updateSessionServer: 'Обновите Spektr Server для безопасного удаления сессий.',
  loginActive: 'Завершите текущий вход или отмените его.',
  /** @param {string} seconds */
  loginRetryAfter: seconds => `Telegram ограничил число попыток. Повторите вход через ${seconds} с.`,
  restartLogin: 'Начните вход в сессию заново.',
  missingCategory: 'Выберите категорию групп и каналов.',
  invalidRefresh: 'Проверьте параметры обновления списка.',
  missingTargets: 'Введите список ссылок.',
  targetImportTooLarge: 'Список слишком большой. Разделите его на части и отправьте по очереди.',
  invalidReference: 'Проверьте ссылку, @имя или хеш приглашения.',
  invalidPostLink: 'Ссылка на сообщение Telegram недействительна.',
  openLinkFailed: 'Не удалось открыть ссылку Telegram в системе.',
  importFailed: 'Не удалось отправить список на сервер.',
  updateCatalogServer: 'Обновите Spektr Server для работы с версиями записей и коллекций.',
  invalidImportResult: 'Сервер вернул некорректный результат импорта.',
  /** @param {number} bytes */
  collectionTooLarge: bytes => `Название коллекции должно занимать не более ${bytes} байт в UTF-8.`,
  /** @param {number} kib */
  requestTooLarge: kib => `Размер запроса превышает ${kib} КиБ. Сократите введённый текст.`,
  /** @param {number} kib */
  ruleTooLarge: kib => `Размер одной записи превышает лимит запроса ${kib} КиБ.`,
  invalidLoginOrder: 'Сервер нарушил порядок шагов входа.',
  unknownLoginStep: 'Сервер вернул неизвестный шаг входа.',
  incompleteLogin: 'Сервер завершил вход до подключения сессии.',
  waitLoginStep: 'Дождитесь следующего шага входа.',
  rpcFailed: 'Служба Telegram не смогла выполнить операцию.',
  requestFailed: 'Не удалось выполнить запрос к службе Telegram.',
});

export const loginMessages = Object.freeze({
  invalid_answer: 'Telegram отклонил код или пароль. Начните вход заново.',
  expired_code: 'Срок действия кода Telegram истёк. Запросите новый код.',
  unregistered: 'К этому номеру не привязан аккаунт Telegram.',
});

export const participationMessages = Object.freeze({
  telegram_restricted: 'Telegram ограничил действия аккаунта. Проверьте статус аккаунта в Telegram и обратитесь к администратору Spektr.',
  cleanup_running: 'Сейчас идёт очистка диалогов. Дождитесь её завершения и включите автовступление.',
  session_offline: 'Сессия отключена. Подключите её и повторите попытку.',
  identity_conflict: 'Имя сессии или аккаунт Telegram уже заняты. Проверьте, под каким именем сохранён аккаунт.',
  session_busy: 'Сессия выполняет другую операцию. Попробуйте ещё раз после её завершения.',
  telegram_wait: 'Telegram временно ограничил вступления для этого аккаунта. Попробуйте позже.',
});

const scenarioChanged = 'Сценарий уже изменён. Загрузите актуальную версию и проверьте свои изменения.';
const sessionChanged = 'Сменился аккаунт Telegram. Откройте список заново.';
const updateCaptureServer = 'Обновите Spektr Server для работы с версиями сценариев.';
const incompleteMatch = 'Получена неполная запись. Обновите ленту.';
const incompleteCatalog = 'Получен неполный каталог. Обновите список.';

const departureErrors = Object.freeze({
  [grpc.status.FAILED_PRECONDITION]: 'Сервер не смог подтвердить аккаунт для выхода. Проверьте сессию и обновите её список групп.',
  [grpc.status.NOT_FOUND]: 'Группа уже исчезла из списка сессии. Обновите список.',
});

const catalogChanges = Object.freeze({
  [grpc.status.ABORTED]: 'Другой пользователь изменил данные. Обновите список и проверьте изменения перед повторной попыткой.',
  [grpc.status.NOT_FOUND]: 'Запись или коллекция больше недоступна. Обновите список.',
});

const catalogStreamErrors = Object.freeze({
  [grpc.status.OUT_OF_RANGE]: 'Каталог превышает допустимый размер. Сократите объём справочника.',
  [grpc.status.DATA_LOSS]: incompleteCatalog,
  [grpc.status.UNIMPLEMENTED]: 'Для загрузки большого каталога обновите Spektr Server.',
});

export const rpcMethodMessages = Object.freeze({
  listRules: { [grpc.status.DATA_LOSS]: incompleteCatalog },
  streamRules: catalogStreamErrors,
  streamCaptureScenarios: catalogStreamErrors,
  previewSessionCleanupChecked: {
    [grpc.status.ABORTED]: sessionChanged,
    [grpc.status.UNIMPLEMENTED]: 'Для безопасной очистки диалогов обновите Spektr Server.',
  },
  deleteSessionChecked: {
    [grpc.status.UNIMPLEMENTED]: telegramMessages.updateSessionServer,
    [grpc.status.FAILED_PRECONDITION]: 'Сессия активна или ещё выполняет операцию. Обновите список сессий.',
    [grpc.status.ABORTED]: 'Сессия изменилась или занята. Обновите список и подтвердите удаление заново.',
    [grpc.status.NOT_FOUND]: 'Сессия больше не сохранена на сервере.',
  },
  saveCaptureScenario: {
    [grpc.status.ABORTED]: scenarioChanged,
    [grpc.status.ALREADY_EXISTS]: 'Сценарий с таким названием уже существует.',
    [grpc.status.NOT_FOUND]: 'Сценарий или коллекция удалены. Откройте настройки заново.',
  },
  deleteCaptureScenario: {
    [grpc.status.ABORTED]: scenarioChanged,
    [grpc.status.NOT_FOUND]: 'Сценарий уже удалён. Обновите список.',
    [grpc.status.FAILED_PRECONDITION]: 'Сценарий используется. Сначала снимите его со всех чатов.',
  },
  saveRule: {
    ...catalogChanges,
    [grpc.status.UNIMPLEMENTED]: telegramMessages.updateCatalogServer,
  },
  listMatches: {
    [grpc.status.DATA_LOSS]: incompleteMatch,
    [grpc.status.OUT_OF_RANGE]: 'Ответ ленты слишком большой. Обновите сервер и повторите загрузку.',
  },
  streamMatch: {
    [grpc.status.OUT_OF_RANGE]: 'Данные совпадения превышают допустимый размер. Уточните фильтры ленты.',
    [grpc.status.DATA_LOSS]: incompleteMatch,
    [grpc.status.UNIMPLEMENTED]: 'Для загрузки крупного совпадения обновите Spektr Server.',
  },
  deleteRule: catalogChanges,
  saveCollection: catalogChanges,
  deleteCollection: {
    ...catalogChanges,
    [grpc.status.FAILED_PRECONDITION]: 'Коллекция используется в сценарии сбора. Сначала измените или удалите сценарий.',
  },
  saveReview: { [grpc.status.ABORTED]: 'Запись уже изменена. Обновите ленту и откройте её снова.' },
  setPreferences: { [grpc.status.ABORTED]: 'Настройки изменились. Снова откройте раздел.' },
  requestBackup: { [grpc.status.FAILED_PRECONDITION]: 'Служба копирования отключена или уже занята.' },
  listDeferredReplies: { [grpc.status.UNIMPLEMENTED]: updateCaptureServer },
  listMonitoring: { [grpc.status.UNIMPLEMENTED]: updateCaptureServer },
  controlSource: {
    [grpc.status.ABORTED]: 'Источник изменился. Обновите мониторинг.',
    [grpc.status.UNIMPLEMENTED]: updateCaptureServer,
    [grpc.status.FAILED_PRECONDITION]: 'Проверьте подключение сессии, активные правила и паузу сбора для этого чата.',
  },
  getChatCapture: {
    [grpc.status.ABORTED]: sessionChanged,
    [grpc.status.UNIMPLEMENTED]: updateCaptureServer,
  },
  setChatCapture: {
    [grpc.status.ABORTED]: 'Изменился аккаунт, сценарий или настройки чатов. Проверьте актуальные данные перед сохранением.',
    [grpc.status.FAILED_PRECONDITION]: 'Для назначения сценария обновите клиент и заново откройте настройки сбора.',
    [grpc.status.NOT_FOUND]: 'Чат или сценарий больше недоступен. Обновите список и повторите выбор.',
  },
  createSession: {
    [grpc.status.ABORTED]: 'Вход для этого номера уже выполняется. Дождитесь завершения текущей попытки.',
  },
  listSessionErrors: {
    [grpc.status.ABORTED]: 'Данные сессии изменились. Нажмите «Обновить», чтобы перечитать журнал.',
    [grpc.status.NOT_FOUND]: 'Сессия больше не сохранена на сервере.',
    [grpc.status.UNIMPLEMENTED]: 'Обновите Spektr Server до версии с журналом ошибок Telegram.',
  },
  deleteTarget: {
    ...departureErrors,
    [grpc.status.ABORTED]: 'Состояние очереди изменилось или операция ещё выполняется. Обновите список и повторите удаление.',
  },
  leaveMembershipChecked: {
    ...departureErrors,
    [grpc.status.ABORTED]: 'Данные сессии изменились или она занята. Заново откройте группу и проверьте аккаунт.',
  },
  setParticipationChecked: {
    [grpc.status.ABORTED]: 'Аккаунт Telegram изменился. Обновите список сессий и проверьте аккаунт.',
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
