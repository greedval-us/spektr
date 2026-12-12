import type { LoginChallenge__Output as Challenge } from '../../../.cache/grpc/spektr/v1/LoginChallenge.js';
import type { ConnectSessionRequest__Output as Account } from '../../../.cache/grpc/spektr/v1/ConnectSessionRequest.js';
import type { SessionInfo__Output as Session } from '../../../.cache/grpc/spektr/v1/SessionInfo.js';
import type { ConnectedSession__Output as ConnectedSession } from '../../../.cache/grpc/spektr/v1/ConnectedSession.js';
import type { SessionErrorEntry__Output as SessionErrorEntry } from '../../../.cache/grpc/spektr/v1/SessionErrorEntry.js';
import type { CleanupPreview__Output as CleanupPreview } from '../../../.cache/grpc/spektr/v1/CleanupPreview.js';
import type { CleanupProgress__Output as CleanupWire } from '../../../.cache/grpc/spektr/v1/CleanupProgress.js';
import type { cleanupStatuses } from '../contracts/transport.js';
import type { Cursor } from './common.ts';

export type { Account, Session, ConnectedSession, SessionErrorEntry, CleanupPreview };

export type CleanupProgress = Omit<CleanupWire, 'status'> & {
  status: keyof typeof cleanupStatuses;
};

export interface SessionsApi {
  listSessions(): Promise<{ sessions: Session[] }>;
  connectSession(input: Account): Promise<ConnectedSession>;
  deleteSession(input: Account & { expectedRevision: string }): Promise<Account & {
    queuedCount: number; coveredCount: number; needsInviteCount: number;
  }>;
  setParticipation(input: Account & { enabled: boolean; expectedUserId: string }): Promise<Session>;
  listSessionErrors(input: Account & Cursor): Promise<{ entries: SessionErrorEntry[]; nextBeforeId: string }>;
  previewSessionCleanup(input: Account & { expectedUserId: string }): Promise<CleanupPreview>;
  cleanSession(input: Account & { previewId: string }): Promise<CleanupProgress>;
  getSessionCleanup(input: Account & { expectedUserId: string; jobId?: string }): Promise<CleanupProgress>;
}

export type LoginStep = { connected: ConnectedSession; challenge?: never }
  | { connected?: never; challenge: { kind: Exclude<Challenge['kind'], 'UNSPECIFIED'> } };
export interface LoginApi {
  startLogin(input: Account & { phoneNumber: string }): Promise<LoginStep>;
  answerLogin(input: { value: string }): Promise<LoginStep>;
  cancelLogin(): Promise<void>;
}
