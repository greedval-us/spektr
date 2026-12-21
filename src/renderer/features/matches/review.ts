import type { ReviewFilter } from '../../api/types.ts';

export const statuses = { new: 'Новое', working: 'В работе', done: 'Обработано', rejected: 'Отклонено' };
export const defaults: ReviewFilter = { account: '', source: '', start: '', end: '', status: '', tag: '', favorites: false,
  grouping: '', thread: '', senderId: '' };
export const statusLabel = (key: string) => Object.hasOwn(statuses, key) ? statuses[key as keyof typeof statuses] : key;
