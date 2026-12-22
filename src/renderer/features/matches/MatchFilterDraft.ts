import type { MatchFilters } from './stores/matchPage.ts';
import { defaults } from './review.ts';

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
