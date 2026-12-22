import type { ConversationPage__Output as ConversationPage } from '../../../.cache/grpc/spektr/v1/ConversationPage.js';
import type { ReviewFilter__Output as ReviewFilter } from '../../../.cache/grpc/spektr/v1/ReviewFilter.js';
import type { ReviewInput__Output as ReviewInput } from '../../../.cache/grpc/spektr/v1/ReviewInput.js';
import type { ActivityPage__Output as ActivityPage } from '../../../.cache/grpc/spektr/v1/ActivityPage.js';
import type { WorkspaceSettings__Output as WorkspaceSettings } from '../../../.cache/grpc/spektr/v1/WorkspaceSettings.js';
import type { RulePreview__Output as RulePreview } from '../../../.cache/grpc/spektr/v1/RulePreview.js';
import type { RulePreviewResult__Output as RulePreviewResult } from '../../../.cache/grpc/spektr/v1/RulePreviewResult.js';
import type { MatchReason__Output as ReasonWire } from '../../../.cache/grpc/spektr/v1/MatchReason.js';
import type { MatchObservation__Output as ObservationWire } from '../../../.cache/grpc/spektr/v1/MatchObservation.js';
import type { matchSortFields } from '../contracts/matches.js';
import type { matchKinds } from '../config/telegram.js';
import type { RuleInput } from './rules.ts';
import type { Cursor, Directory, EmptyReply } from './common.ts';

export type Reason = Omit<ReasonWire, 'kind'> & { kind: RuleInput['kind'] };
export type Observation = Omit<ObservationWire, 'kind' | 'reasons'> & {
  kind: keyof typeof matchKinds; reasons: Reason[];
};

export type MatchPageQuery = Cursor & {
  search?: string; kind?: '' | Observation['kind']; collection?: string; collections?: string[]; minPriority?: string;
  sortBy?: typeof matchSortFields[number];
  ascending?: boolean;
  unreadOnly?: boolean;
  review?: ReviewFilter;
  knownCollectionsVersion?: string;
};

export type MatchPage = { items: Observation[]; nextBeforeId: string } & Directory<string>;

export type { ReviewFilter, ReviewInput, WorkspaceSettings, ActivityPage };

export type { ConversationPage };
export type ConversationMessage = ConversationPage['items'][number];
export type MatchLinkKind = 'post' | 'comment';

export interface MatchesApi {
  resolveMatchLink(input: { id: string; kind: MatchLinkKind }): Promise<{ url: string }>;
  readConversation(input: { id: string; cursor: number; newer: boolean; wholeChat: boolean }): Promise<ConversationPage>;
  readAvatar(input: { id: string; key: string }): Promise<{ base64: string; avatarKey?: string }>;
  readAttachment(input: { id: string; messageId: number; photo: boolean }): Promise<{ base64: string }>;
  saveReview(input: ReviewInput): Promise<EmptyReply>;
  previewRules(input: RulePreview): Promise<RulePreviewResult>;
  getActivity(): Promise<ActivityPage>;
  setPreferences(input: WorkspaceSettings): Promise<EmptyReply>;
  requestBackup(): Promise<EmptyReply>;
  listMatches(input?: MatchPageQuery): Promise<MatchPage>;
  getMatchUnreadCount(): Promise<{ count: string }>;
  getFilteredMatchUnreadCount(input: MatchPageQuery): Promise<{ count: string }>;
  markFilteredMatchesViewed(input: MatchPageQuery): Promise<EmptyReply>;
  markMatchesViewed(input: { ids: string[] }): Promise<{ count: string }>;
  markMatchesUnread(input: { ids: string[] }): Promise<{ count: string }>;
  openTelegramLink(url: string): Promise<void>;
}
