import type { UnavailableFilter } from '../api/types.ts';
import { lookup } from './lookup.ts';
import { telegramErrorLabel } from './sessionErrors.js';

export const accessFilters: Record<UnavailableFilter, string> = {
  all: 'Все состояния',
  membership_missing: 'Участие не подтверждено',
  access_lost: 'Доступ потерян',
  awaiting_approval: 'Заявка ждёт одобрения',
  replacement: 'Замена сессии',
  restricted: 'Есть ограничения',
  invalid_peer: 'Чат не распознан',
  archived: 'В архиве',
  recovered: 'Доступ восстановлен',
};

const reasons = {
  membership_missing: 'Чата нет в последнем списке групп сессии.',
  awaiting_approval: 'Администратор ещё не одобрил заявку.',
  membership_restored: 'Участие снова подтверждено.',
  reassigned: 'Назначена другая сессия.',
  departed: 'Сессия вышла из чата.',
};

export const accessStatus = (status: string) => lookup(accessFilters, status) ?? 'Состояние неизвестно';
export const accessReason = (reason: string) =>
  lookup(reasons, reason) ?? telegramErrorLabel(reason) ?? 'Причина неизвестна.';
