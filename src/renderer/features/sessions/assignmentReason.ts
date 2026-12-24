const reasons = new Map([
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
