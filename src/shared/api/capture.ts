import type { ChatCaptureSelection__Output as Selection } from '../../../.cache/grpc/spektr/v1/ChatCaptureSelection.js';
import type { ChatCaptureState__Output as CaptureState } from '../../../.cache/grpc/spektr/v1/ChatCaptureState.js';
import type { CaptureScenario__Output as Scenario } from '../../../.cache/grpc/spektr/v1/CaptureScenario.js';
import type { DeferredReplyPage__Output } from '../../../.cache/grpc/spektr/v1/DeferredReplyPage.js';
import type { MonitorPage__Output } from '../../../.cache/grpc/spektr/v1/MonitorPage.js';
import type { Collection } from './rules.ts';
import type { Membership } from './targets.ts';
import type { EmptyReply, Identity, SaveIdentity } from './common.ts';
import type { unavailableFilters } from '../config/capture.js';

export type { Selection, CaptureState, Scenario };
export type UnavailableFilter = typeof unavailableFilters[number];

export type CaptureChange = Selection & { expected?: CaptureState[] } & (
  | { paused: boolean; scenarioId?: never; expectedScenarioVersion?: '' }
  | { paused?: boolean; scenarioId: ''; expectedScenarioVersion?: '' }
  | { paused?: boolean; scenarioId: string; expectedScenarioVersion: string }
);

export interface CaptureApi {
  listMonitoring(input: { search: string; offset: number; unavailableFilter?: UnavailableFilter }): Promise<MonitorPage__Output>;
  listDeferredReplies(input: { accountName: string; userId: string; chatId: string; afterId: number }): Promise<DeferredReplyPage__Output>;
  controlSource(input: { accountName: string; userId: string; chatId: string; action: string; revision: string }): Promise<EmptyReply>;
  getChatCapture(input: Selection): Promise<{ memberships: Membership[] }>;
  setChatCapture(input: CaptureChange): Promise<EmptyReply>;
  listCaptureScenarios(): Promise<{ collections: Collection[]; scenarios: Scenario[] }>;
  saveCaptureScenario(input: Omit<Scenario, keyof Identity | 'usageCount'> & SaveIdentity): Promise<Scenario>;
  deleteCaptureScenario(input: Identity): Promise<EmptyReply>;
}
