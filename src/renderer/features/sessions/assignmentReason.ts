const reasons = new Map([
  ['capacity', 'Пауза из-за нагрузки'],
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
