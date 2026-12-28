const stages: Record<string, string> = {
  access: 'Доступ к группе', message: 'Получение сообщения', context: 'Контекст ответа',
  root: 'Начало ветки', parent: 'Получение оригинала по ответу',
  group: 'Связь группы с каналом', discussion: 'Проверка публикации канала',
};

const results: Record<string, string> = {
  not_readable: 'Нет подтверждённого доступа к чату',
  not_confirmed: 'Проверка не завершена', cached_unverified: 'Контекст из кеша не подтвердил источник ответа',
  no_header: 'Нет подтверждённой связи с исходным сообщением', wrong_peer: 'Telegram вернул другой чат',
  wrong_id: 'ID сообщения в ответе Telegram не совпал', protected: 'Источник ограничивает доступ или сохранение',
  message_missing: 'Telegram не вернул сообщение', parent_missing: 'Telegram не вернул исходное сообщение',
  message_unverified: 'Сообщение не подтверждено',
  thread_missing: 'Telegram не вернул начало ветки', origin_unverified: 'Метаданных пересылки недостаточно для привязки',
  channel_paused: 'Чтение канала отключено', channel_unavailable: 'Канал недоступен для проверки',
  linked_group: 'Telegram подтвердил связь группы с каналом, но оригинал недоступен',
  group_unconfirmed: 'Telegram не подтвердил отсутствие связанного канала',
  post_missing: 'Telegram не вернул обсуждение публикации', post_invalid: 'Telegram отклонил ID публикации или темы',
  verified: 'Публикация подтверждена', unlinked: 'У группы нет связанного канала',
  limited: 'Telegram ограничил частоту запросов', timeout: 'Время ожидания ответа истекло',
  temporary: 'Временный сбой запроса', denied: 'Telegram отказал в доступе',
  failed: 'Ошибка запроса', paused: 'Проверка приостановлена',
  history_deferred: 'Проверка истории отложена до следующего обхода. Попытка не израсходована',
};

export function checkLabel(stage: string, result: string) {
  if (!stage) return 'Подробности проверки ещё не записаны';
  const step = Object.hasOwn(stages, stage) ? stages[stage] : 'Проверка';
  const detail = Object.hasOwn(results, result) ? results[result] : 'Нет данных о результате';
  return [step, detail].join(' · ');
}
