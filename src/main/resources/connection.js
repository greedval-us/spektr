import { MAX_PORT, MIN_PORT } from '../../shared/config/network.js';

export const connectionMessages = Object.freeze({
  invalidIp: 'Введите IP-адрес сервера в формате IPv4 или IPv6.',
  missingIp: 'Сначала укажите IP-адрес сервера в настройках.',
  invalidPort: `Введите порт от ${MIN_PORT} до ${MAX_PORT}.`,
  tlsRequired: 'Для подключения по сети включите TLS.',
  invalidToken: 'Проверьте токен сервера.',
  invalidTransport: 'Проверьте параметры соединения.',
  credentialsMismatch: 'Параметры подключения не соответствуют выбранному серверу.',
  keyringUnavailable: 'Защищённое хранилище токенов недоступно.',
  connectFirst: 'Подключите службу Telegram к серверу.',
  tokenRejected: 'Сервер отклонил сохранённый токен. Клиент запросит новый токен автоматически.',
  restoreFailed: 'Не удалось подключиться к сохранённому серверу. Повторите попытку.',
  saveFailed: 'Подключение установлено, но сохранить токен для следующего запуска не удалось.',
  serverOutdated: 'Обновите Spektr Server для подключения этого устройства.',
  reconnecting: 'Связи с сервером нет. Подключаемся автоматически…',
  endpointSaveFailed: 'Не удалось прочитать или сохранить адрес сервера. Проверьте доступ к профилю Spektr.',
});
