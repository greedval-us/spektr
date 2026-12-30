const reasons = new Map([
  ['capacity', 'Пауза из-за нагрузки'],
  ['global_capacity', 'Замедление или нехватка резерва общей очереди'],
  ['local_capacity', 'Очередь сессии перегружена'],
  ['deadline_risk', 'Риск не успеть проверить обсуждения за 5 минут'],
  ['recovering', 'Восстановление после ограничения Telegram'],
  ['warming', 'Ожидание первого обхода'],
  ['cooldown', 'Интервал между вступлениями'],
  ['balancing', 'Выравнивание нагрузки'],
  ['syncing', 'Синхронизация групп'],
  ['unhealthy', 'Пауза или сбой сбора'],
  ['restricted', 'Ограничения аккаунта'],
  ['paused', 'Вступления выключены'],
  ['', 'Готова к вступлению'],
]);

export function assignmentReason(reason: string) {
  return reasons.get(reason) ?? 'Нет данных';
}
