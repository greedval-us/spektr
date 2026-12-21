import type { MatchFilters } from './stores/matchPage.ts';
import { defaults } from './review.ts';

export class MatchFilterDraft {
  basic: MatchFilters;
  review: typeof defaults;
  invalidPriority = false;

  constructor(filters: MatchFilters) {
    this.basic = { ...filters };
    this.review = { ...defaults, ...filters.review };
  }

  get invalidDates() {
    return !!this.review.end && this.review.start > this.review.end;
  }

  get invalid() {
    return this.invalidDates || this.invalidPriority;
  }

  snapshot(): MatchFilters {
    const { account, source, tag } = this.review;
    return { ...this.basic, review: { ...this.review, account: account.trim(), source: source.trim(), tag: tag.trim() } };
  }

  reset() {
    this.basic = { ...this.basic, search: '', kind: '', collection: '', minPriority: '' };
    this.review = { ...defaults };
    this.invalidPriority = false;
  }
}
