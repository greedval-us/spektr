import { matchesText } from '../../resources/matches.js';
import type { MatchFilters } from './stores/matchPage.ts';
import { defaults, statusLabel } from './review.ts';

type Criterion = { key: string; label: string; clear: Partial<MatchFilters> };

// The search box and unread toggle have their own controls outside the dialog.
export function activeFilters({ kind, collections, review }: MatchFilters): Criterion[] {
  const items: Criterion[] = [];
  if (collections.length) {
    items.push({ key: 'collections', label: collections.join(', '), clear: { collections: [] } });
  }
  if (kind) items.push({ key: 'kind', label: matchesText.kindFilters[kind], clear: { kind: '' } });
  if (!review) return items;
  const labels = {
    senderId: 'Автор · ' + review.senderId,
    thread: 'Ветка обсуждения',
    account: 'Сессия · ' + review.account,
    source: 'Чат · ' + review.source,
    tag: 'Метка · ' + review.tag,
    favorites: 'Избранное',
    start: 'С ' + review.start,
    end: 'По ' + review.end,
    status: statusLabel(review.status),
    grouping: review.grouping === 'copies' ? 'Без дублей' : 'По публикации',
  } satisfies Record<keyof typeof defaults, string>;
  for (const key of Object.keys(labels) as (keyof typeof labels)[]) {
    if (review[key]) items.push({
      key, label: labels[key], clear: { review: { ...review, [key]: defaults[key] } },
    });
  }
  return items;
}
