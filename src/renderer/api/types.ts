import type { captureFilters, membershipKinds } from '../../shared/config/capture.js';
import type { DEFAULT_SETTINGS } from '../../shared/config/preferences.js';
import type { matchKinds } from '../../shared/config/telegram.js';

type Cursor = { beforeId?: string; limit?: number };
type EmptyReply = Record<string, never>;
type Account = { accountName: string };
type ConnectedSession = Account & { userId: string };
type Identity = { id: string; version: string };
type SaveIdentity = Identity | { id?: ''; version?: '' };
type Session = ConnectedSession & { connected: boolean; acceptsJoins: boolean; revision?: string; joinedCount?: number };
type SessionErrorEntry = {
  id: string; occurredAt: string; operation: string; method: string; reason: string; rpcCode?: number; retryAt: string;
};
type CleanupPreview = Account & {
  previewId: string; total: number; groups: number; channels: number; privateChats: number; owned: number;
};
type CleanupProgress = Account & {
  jobId: string; status: 'idle' | 'queued' | 'running' | 'succeeded' | 'partial' | 'failed';
  total: number; removed: number; skipped: number; failed: number; remainingDialogs: number;
  unresolvedRequests: number; reason: string; retryAfterSeconds: number; verified: boolean;
};
type RuleInput = { kind: 'phrase' | 'sender'; value: string; priority: number; comment?: string; collectionId?: string };
type Rule = Required<RuleInput> & Identity & { enabled: boolean };
type Collection = Identity & { name: string };
type Scenario = Collection & { collectionId: string; minPriority: number; usageCount: number };
type Target = Account & {
  id: string; status: string; chatId: string; reference: string; attemptCount?: number;
  nextAttemptAt?: string; failureReason?: string; nextCheckAt?: string;
};
type TargetPage = { targets: Target[]; nextBeforeId: string };
type MembershipKey = Account & { chatId: string };
type DeleteTarget =
  | { id: string; expectedAccountName?: string; expectedChatId?: string; accountName?: never; chatId?: never; expectedUserId?: never }
  | (MembershipKey & { expectedUserId: string; id?: never; expectedAccountName?: never; expectedChatId?: never });
type Membership = {
  chatId: string; title: string; username: string; kind: keyof typeof membershipKinds;
  paused?: boolean; scenarioId?: string; scenarioName?: string; scenarioVersion?: string;
};
type MembershipDetails = {
  membership: Membership; description?: string; participantCount?: number; role?: 'owner' | 'admin' | 'member';
  forum?: boolean; verified?: boolean; source: 'cached' | 'live'; updatedAt: string;
};
type MembershipQuery = Account & Cursor & {
  refresh?: boolean; search?: string; kind?: '' | keyof typeof membershipKinds; capture?: '' | keyof typeof captureFilters;
};
type Selection = ConnectedSession & { chatIds: string[] };
type CaptureState = { chatId: string; paused: boolean; scenarioId: string };
type CaptureChange = Selection & { expected?: CaptureState[] } & (
  | { paused: boolean; scenarioId?: never; expectedScenarioVersion?: '' }
  | { paused?: boolean; scenarioId: ''; expectedScenarioVersion?: '' }
  | { paused?: boolean; scenarioId: string; expectedScenarioVersion: string }
);
type Access = {
  configured: boolean; remembered: boolean; ip: string; healthPort: number | null;
  port?: number; tls?: boolean; approvalCode: string; restoreError: string;
};
export type Reason = {
  kind: 'phrase' | 'sender'; value: string; matchedText: string; priority: number; collection: string; comment: string;
};
export type Observation = {
  id: string; account: string; chatTitle: string; sender: string; sentAt: string; kind: keyof typeof matchKinds;
  text: string; postUrl: string; commentUrl: string; priority: number; reasons: Reason[]; viewed: boolean;
};

export interface RulesApi {
  listRules(query?: { offset?: number; limit?: number; collectionId?: string }): Promise<{
    rules: Rule[]; collections: Collection[]; total: number;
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
  listSessionMemberships(input: MembershipQuery): Promise<{
    memberships: Membership[]; snapshotUserId?: string; nextBeforeId: string;
    syncedAt: string; syncState: 'ready' | 'syncing' | 'error' | 'offline';
  }>;
  listSessionTargets(input: Account & Cursor & { category: 'joined' | 'waiting' }): Promise<TargetPage>;
}

export interface MatchesApi {
  listMatches(input?: Cursor & { search?: string; kind?: '' | Observation['kind']; collection?: string; minPriority?: string }):
    Promise<{ items: Observation[]; nextBeforeId: string; collections: string[] }>;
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

type LoginStep = { connected: ConnectedSession; challenge?: never }
  | { connected?: never; challenge: { kind: keyof typeof import('../resources/sessions.js').loginFields } };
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

type Settings = {
  -readonly [Key in keyof typeof DEFAULT_SETTINGS]: (typeof DEFAULT_SETTINGS)[Key] extends boolean ? boolean : string;
};
export interface SettingsApi {
  read(): Promise<Settings>;
  set<Key extends keyof Settings>(key: Key, value: Settings[Key]): Promise<Settings>;
}

type Endpoint = { ip: string; port: number };
type Disconnected = { endpoint: null; status: 'disconnected' };
type Health = { endpoint: Endpoint; status: 'connected' | 'database_unavailable' | 'invalid_response' | 'unreachable' };
export interface ServerApi {
  read(): Promise<Health | Disconnected>;
  connect(input: Endpoint & ({ grpcPort: number; tls: boolean } | { grpcPort?: never; tls?: never })): Promise<Health>;
  disconnect(): Promise<Disconnected>;
}
