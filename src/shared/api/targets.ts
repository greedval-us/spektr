import type { JoinTargetInfo__Output as Target } from '../../../.cache/grpc/spektr/v1/JoinTargetInfo.js';
import type { TargetList__Output as TargetPage } from '../../../.cache/grpc/spektr/v1/TargetList.js';
import type { MembershipInfo__Output as MembershipWire } from '../../../.cache/grpc/spektr/v1/MembershipInfo.js';
import type { captureFilters, membershipKinds } from '../config/capture.js';
import type { Account } from './sessions.ts';
import type { Cursor } from './common.ts';

export type { Target, TargetPage };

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

export type MembershipPage = {
  memberships: Membership[]; snapshotUserId?: string; nextBeforeId: string;
  syncedAt: string; syncState: '' | 'ready' | 'syncing' | 'error' | 'offline';
};

export interface TargetsApi {
  listTargets(input?: Cursor & { search?: string; status?: string }): Promise<TargetPage>;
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
