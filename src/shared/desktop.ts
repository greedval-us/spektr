import type { Access, Endpoint } from './connection.ts';
export type { Access, Endpoint };
import type { LoginChallenge__Output as Challenge } from '../../.cache/grpc/spektr/v1/LoginChallenge.js';
import type { ConnectSessionRequest__Output as Account } from '../../.cache/grpc/spektr/v1/ConnectSessionRequest.js';
import type { SessionInfo__Output as Session } from '../../.cache/grpc/spektr/v1/SessionInfo.js';
import type { ConnectedSession__Output as ConnectedSession } from '../../.cache/grpc/spektr/v1/ConnectedSession.js';
import type { SessionErrorEntry__Output as SessionErrorEntry } from '../../.cache/grpc/spektr/v1/SessionErrorEntry.js';
import type { CleanupPreview__Output as CleanupPreview } from '../../.cache/grpc/spektr/v1/CleanupPreview.js';
import type { JoinTargetInfo__Output as Target } from '../../.cache/grpc/spektr/v1/JoinTargetInfo.js';
import type { TargetList__Output as TargetPage } from '../../.cache/grpc/spektr/v1/TargetList.js';
import type { ChatCaptureSelection__Output as Selection } from '../../.cache/grpc/spektr/v1/ChatCaptureSelection.js';
import type { ChatCaptureState__Output as CaptureState } from '../../.cache/grpc/spektr/v1/ChatCaptureState.js';
import type { RuleCollection__Output as Collection } from '../../.cache/grpc/spektr/v1/RuleCollection.js';
import type { CaptureScenario__Output as Scenario } from '../../.cache/grpc/spektr/v1/CaptureScenario.js';
import type { CleanupProgress__Output as CleanupWire } from '../../.cache/grpc/spektr/v1/CleanupProgress.js';
import type { MatchReason__Output as ReasonWire } from '../../.cache/grpc/spektr/v1/MatchReason.js';
import type { MatchObservation__Output as ObservationWire } from '../../.cache/grpc/spektr/v1/MatchObservation.js';
import type { MembershipInfo__Output as MembershipWire } from '../../.cache/grpc/spektr/v1/MembershipInfo.js';
import type { captureFilters, membershipKinds } from './config/capture.js';
import type { DEFAULT_SETTINGS } from './config/preferences.js';
import type { matchKinds } from './config/telegram.js';

export type { Account, Session, ConnectedSession, SessionErrorEntry, CleanupPreview, Target, TargetPage, Selection, CaptureState, Collection, Scenario };

export type Cursor = { beforeId?: string; limit?: number };
export type EmptyReply = Record<string, never>;
export type Identity = { id: string; version: string };
export type SaveIdentity = Identity | { id?: ''; version?: '' };
export type CleanupProgress = Omit<CleanupWire, 'status'> & {
  status: 'idle' | 'queued' | 'running' | 'succeeded' | 'partial' | 'failed';
};
export type RuleInput = { kind: 'phrase' | 'sender'; value: string; priority: number; comment?: string; collectionId?: string };
export type Rule = Required<RuleInput> & Identity & { enabled: boolean };
export type MembershipKey = Account & { chatId: string };
export type DeleteTarget =
  | { id: string; expectedAccountName?: string; expectedChatId?: string; accountName?: never; chatId?: never; expectedUserId?: never }
  | (MembershipKey & { expectedUserId: string; id?: never; expectedAccountName?: never; expectedChatId?: never });
export type Membership = Omit<MembershipWire, 'kind'> & { kind: keyof typeof membershipKinds };
export type MembershipDetails = {
  membership: Membership; description?: string; participantCount?: number; role?: 'owner' | 'admin' | 'member';
  forum?: boolean; verified?: boolean; source: 'cached' | 'live'; updatedAt: string;
};
export type MembershipQuery = Account & Cursor & {
  refresh?: boolean; search?: string; kind?: '' | keyof typeof membershipKinds; capture?: '' | keyof typeof captureFilters;
};
export type CaptureChange = Selection & { expected?: CaptureState[] } & (
  | { paused: boolean; scenarioId?: never; expectedScenarioVersion?: '' }
  | { paused?: boolean; scenarioId: ''; expectedScenarioVersion?: '' }
  | { paused?: boolean; scenarioId: string; expectedScenarioVersion: string }
);
export type Reason = Omit<ReasonWire, 'kind'> & { kind: RuleInput['kind'] };
export type Observation = Omit<ObservationWire, 'kind' | 'reasons'> & {
  kind: keyof typeof matchKinds; reasons: Reason[];
};

export interface RulesApi {
  listRules(query?: { cursor?: string; offset?: number; limit?: number; collectionId?: string }): Promise<{
    rules: Rule[]; collections: Collection[]; total: number; nextCursor?: string;
  }>;
  saveRule(input: RuleInput & SaveIdentity): Promise<EmptyReply>;
  deleteRule(input: Identity & Pick<Rule, 'kind'>): Promise<EmptyReply>;
  importRules(input: { rules: Omit<RuleInput, 'collectionId'>[]; collectionId?: string }): Promise<{
    added: number; duplicates: number; failedRule: number; error: string;
  }>;
  saveCollection(input: SaveIdentity & { name: string }): Promise<EmptyReply>;
  deleteCollection(input: Identity): Promise<EmptyReply>;
}

export interface SessionsApi {
  listSessions(): Promise<{ sessions: Session[] }>;
  connectSession(input: Account): Promise<ConnectedSession>;
  deleteSession(input: Account & { expectedRevision: string }): Promise<Account & {
    queuedCount: number; coveredCount: number; needsInviteCount: number;
  }>;
  setParticipation(input: Account & { enabled: boolean; expectedUserId: string }): Promise<Session>;
  listSessionErrors(input: Account & Cursor): Promise<{ entries: SessionErrorEntry[]; nextBeforeId: string }>;
  previewSessionCleanup(input: Account): Promise<CleanupPreview>;
  cleanSession(input: Account & { previewId: string }): Promise<CleanupProgress>;
  getSessionCleanup(input: Account & { jobId?: string }): Promise<CleanupProgress>;
}

export type MembershipPage = {
  memberships: Membership[]; snapshotUserId?: string; nextBeforeId: string;
  syncedAt: string; syncState: '' | 'ready' | 'syncing' | 'error' | 'offline';
};

export interface TargetsApi {
  listTargets(input?: Cursor): Promise<TargetPage>;
  addTarget(input: { reference: string }): Promise<Target>;
  addTargets(input: string): Promise<{
    accepted: number; duplicates: number; remaining: string[]; interrupted: string;
    failures: { line: number; reference: string; message: string }[];
  }>;
  deleteTarget(input: DeleteTarget): Promise<Pick<Target, 'id' | 'status'>>;
  retryTarget(input: { id: string }): Promise<Target>;
  getSessionMembership(input: MembershipKey): Promise<MembershipDetails>;
  listSessionMemberships(input: MembershipQuery): Promise<MembershipPage>;
  listSessionTargets(input: Account & Cursor & { category: 'joined' | 'waiting' }): Promise<TargetPage>;
}

export type MatchPageQuery = Cursor & {
  search?: string; kind?: '' | Observation['kind']; collection?: string; minPriority?: string;
  knownCollectionsVersion?: string;
};

// A null directory confirms the caller's version. An empty array clears the directory.
export type MatchPage = { items: Observation[]; nextBeforeId: string } & (
  | { collections: string[]; collectionsVersion?: string }
  | { collections: null; collectionsVersion: string }
);

export interface MatchesApi {
  listMatches(input?: MatchPageQuery): Promise<MatchPage>;
  getMatchUnreadCount(): Promise<{ count: string }>;
  markMatchesViewed(input: { ids: string[] }): Promise<{ count: string }>;
  openTelegramLink(url: string): Promise<void>;
}

export interface CaptureApi {
  getChatCapture(input: Selection): Promise<{ memberships: Membership[] }>;
  setChatCapture(input: CaptureChange): Promise<EmptyReply>;
  listCaptureScenarios(): Promise<{ collections: Collection[]; scenarios: Scenario[] }>;
  saveCaptureScenario(input: Omit<Scenario, keyof Identity | 'usageCount'> & SaveIdentity): Promise<Scenario>;
  deleteCaptureScenario(input: Identity): Promise<EmptyReply>;
}

export type LoginStep = { connected: ConnectedSession; challenge?: never }
  | { connected?: never; challenge: { kind: Exclude<Challenge['kind'], 'UNSPECIFIED'> } };
export interface LoginApi {
  startLogin(input: Account & { phoneNumber: string }): Promise<LoginStep>;
  answerLogin(input: { value: string }): Promise<LoginStep>;
  cancelLogin(): Promise<void>;
}

export interface ConnectionApi {
  state(): Promise<Access>;
  restore(): Promise<Access>;
  onAccessChanged(listener: (state: Access) => void): () => void;
}

export type Settings = {
  -readonly [Key in keyof typeof DEFAULT_SETTINGS]: (typeof DEFAULT_SETTINGS)[Key] extends boolean ? boolean : string;
};
export interface SettingsApi {
  read(): Promise<Settings>;
  set<Key extends keyof Settings>(key: Key, value: Settings[Key]): Promise<Settings>;
}

export type Disconnected = { endpoint: null; status: 'disconnected' };
export type Health = { endpoint: Endpoint; status: 'connected' | 'database_unavailable' | 'invalid_response' | 'unreachable' };
export interface ServerApi {
  read(): Promise<Health | Disconnected>;
  connect(input: Endpoint & ({ grpcPort: number; tls: boolean } | { grpcPort?: never; tls?: never })): Promise<Health>;
  disconnect(): Promise<Disconnected>;
}

export type TelegramApi = SessionsApi & RulesApi & TargetsApi & MatchesApi & ConnectionApi & CaptureApi & LoginApi;
export type TelegramCalls = Omit<TelegramApi, 'onAccessChanged'>;
export type TelegramHandlers = {
  [K in keyof TelegramCalls]: (...args: Parameters<TelegramCalls[K]>) =>
    ReturnType<TelegramCalls[K]> | Awaited<ReturnType<TelegramCalls[K]>>;
};
export type TelegramChannels = {
  [K in keyof TelegramCalls]: Parameters<TelegramCalls[K]> extends [] ? 'none' : 'input';
};
