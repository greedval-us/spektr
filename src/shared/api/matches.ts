import type { MatchReason__Output as ReasonWire } from '../../../.cache/grpc/spektr/v1/MatchReason.js';
import type { MatchObservation__Output as ObservationWire } from '../../../.cache/grpc/spektr/v1/MatchObservation.js';
import type { matchKinds } from '../config/telegram.js';
import type { RuleInput } from './rules.ts';
import type { Cursor, Directory } from './common.ts';

export type Reason = Omit<ReasonWire, 'kind'> & { kind: RuleInput['kind'] };
export type Observation = Omit<ObservationWire, 'kind' | 'reasons'> & {
  kind: keyof typeof matchKinds; reasons: Reason[];
};

export type MatchPageQuery = Cursor & {
  search?: string; kind?: '' | Observation['kind']; collection?: string; minPriority?: string;
  knownCollectionsVersion?: string;
};

export type MatchPage = { items: Observation[]; nextBeforeId: string } & Directory<string>;

export interface MatchesApi {
  listMatches(input?: MatchPageQuery): Promise<MatchPage>;
  getMatchUnreadCount(): Promise<{ count: string }>;
  markMatchesViewed(input: { ids: string[] }): Promise<{ count: string }>;
  openTelegramLink(url: string): Promise<void>;
}
