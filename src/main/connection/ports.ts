import type { Access, Endpoint } from '../../shared/connection.ts';

export type ServerTarget = Endpoint & { healthPort: number; tls: boolean };
export type Profile = { endpoint: Endpoint | null; target: ServerTarget | null; revision: number; remembered: boolean };
export type AccessState = Omit<Access, 'healthPort' | 'approvalCode'>;

export interface ProfileStore {
  readConnectionSnapshot?(): Profile;
  readServerTarget(): ServerTarget | null;
  readEnrollmentProof(): string | null;
  saveEnrollmentProof(proof: string): void;
  clearServerCredentials(): void;
}
export interface Transport {
  state(snapshot?: Profile): AccessState;
  reset(): void;
  probe(): Promise<unknown>;
  configure(credentials: { port: number; tls: boolean; token: string }): Promise<AccessState>;
  restore(): Promise<AccessState>;
}
export interface Enrollment {
  readonly approvalCode: string;
  request(target: ServerTarget, signal: AbortSignal): Promise<string | undefined>;
  clear(): void;
}
export type ConnectionServices = { store: ProfileStore; telegram: Transport; enrollment: Enrollment };
export type Publish = (access: Access) => void;
export type ConnectionOptions = Omit<ConnectionServices, 'enrollment'> & {
  publish: Publish;
  enroll?: (target: ServerTarget, proof: string, signal: AbortSignal) => Promise<{ token?: string; approvalCode?: string }>;
  approve?: (target: ServerTarget, code: string, proof: string, signal: AbortSignal) => Promise<boolean>;
};
export type ConnectionPhase = { kind: 'idle' | 'unavailable' | 'stopped' }
  | { kind: 'connecting'; controller: AbortController };
export interface ConnectionAttempt {
  success: boolean;
  probeTimedOut: boolean;
  message: string;
  snapshot?: Profile | undefined;
}
