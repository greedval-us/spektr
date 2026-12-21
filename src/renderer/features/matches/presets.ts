import { isNegativeId, isPositiveId } from '../../../shared/contracts/validation.js';
import { parseMatchPage } from '../../../shared/contracts/matches.js';
import type { MatchFilters } from './stores/matches.ts';
import { defaults, statuses } from './review.ts';

type Preset = { name: string; filters: MatchFilters };

export function validPreset(value: unknown): value is Preset {
  if (!value || typeof value !== 'object') return false;
  const { name, filters } = value as Preset;
  if (typeof name !== 'string' || !name.trim() || name.length > 60 || !filters || typeof filters !== 'object') return false;
  const { review, ...query } = filters;
  if (Object.keys(query).some(key => !['search','collection','kind','minPriority','sortBy','ascending','unreadOnly'].includes(key)) ||
      ![query.search, query.collection, query.kind, query.minPriority].every(field => typeof field === 'string') ||
      !parseMatchPage(query).value || !review || typeof review !== 'object') return false;
  // Tabs saved before sender filtering have no senderId.
  const sender = review.senderId;
  if (sender !== undefined && sender !== '' && !isPositiveId(sender) && !isNegativeId(sender)) return false;
  return Object.entries(defaults).every(([key, initial]) => key === 'senderId' || typeof review[key as keyof typeof defaults] === typeof initial)
    && Object.keys(review).every(key => Object.hasOwn(defaults, key))
    && (!review.status || Object.hasOwn(statuses, review.status)) && ['', 'copies', 'post'].includes(review.grouping);
}

export function restoreFilters(filters: MatchFilters): MatchFilters {
  if (!filters.review?.status) return filters;
  return { ...filters, review: { ...filters.review, status: '' } };
}

export function readPresets(storage: Pick<Storage, 'getItem'>, key: string): Preset[] {
  try {
    const data: unknown = JSON.parse(storage.getItem(key) ?? '[]');
    return Array.isArray(data) ? data.filter(validPreset).map(({ name, filters }) =>
      ({ name, filters: restoreFilters(filters) })) : [];
  } catch { return []; }
}
