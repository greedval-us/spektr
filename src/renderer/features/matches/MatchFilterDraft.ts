import type { MatchFilters } from './stores/matchPage.ts';
import { defaults } from './review.ts';

export const periods = [
  { days: 1, label: 'Сегодня' },
  { days: 7, label: '7 дней' },
  { days: 30, label: '30 дней' },
] as const;

type PeriodDays = typeof periods[number]['days'];

function utcPeriod(days: PeriodDays, now: Date) {
  const first = new Date(now);
  first.setUTCDate(first.getUTCDate() - days + 1);
  return { start: first.toISOString().slice(0, 10), end: now.toISOString().slice(0, 10) };
}

export class MatchFilterDraft {
  basic: MatchFilters;
  review: typeof defaults;

  constructor(filters: MatchFilters) {
    this.basic = { ...filters, collections: [...filters.collections] };
    this.review = { ...defaults, ...filters.review };
  }

  get invalidDates() {
    return !!this.review.end && this.review.start > this.review.end;
  }

  hasPeriod(days: PeriodDays, now = new Date()) {
    const { start, end } = utcPeriod(days, now);
    return this.review.start === start && this.review.end === end;
  }

  togglePeriod(days: PeriodDays, now = new Date()) {
    const range = this.hasPeriod(days, now) ? { start: '', end: '' } : utcPeriod(days, now);
    Object.assign(this.review, range);
  }

  snapshot(): MatchFilters {
    const { account, source, tag } = this.review;
    return {
      ...this.basic,
      collections: [...this.basic.collections],
      review: { ...this.review, account: account.trim(), source: source.trim(), tag: tag.trim() },
    };
  }

  reset() {
    this.basic = { ...this.basic, search: '', kind: '', collections: [] };
    this.review = { ...defaults };
  }
}
