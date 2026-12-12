import type { createTelegramChannel } from './channel.js';
import type { handleUnaryCall } from '@grpc/grpc-js';
import type { TelegramSessionsDefinition, TelegramSessionsHandlers } from '../../../.cache/grpc/spektr/v1/TelegramSessions.js';

// grpc.ServiceDefinition has a string index signature. Keep only the actual
// protobuf methods and use their lower camel case names from grpc-js.
type Methods = {
  [K in keyof TelegramSessionsDefinition as string extends K ? never :
    K extends string ? Uncapitalize<K> : never]: TelegramSessionsDefinition[K]
};
export type WireMethod = keyof Methods;
export type UnaryMethod = {
  [M in WireMethod]: TelegramSessionsHandlers[Capitalize<M>] extends handleUnaryCall<
    ReturnType<Methods[M]['requestDeserialize']>, Parameters<Methods[M]['responseSerialize']>[0]
  > ? M : never
}[WireMethod];
export type WireInput<M extends WireMethod> = Parameters<Methods[M]['requestSerialize']>[0];
// An empty generated interface accepts any non-null value. IPC promises an empty object.
type Decoded<T> = T extends object ? keyof T extends never ? Record<string, never> : T : T;
export type WireOutput<M extends WireMethod> = Decoded<ReturnType<Methods[M]['responseDeserialize']>>;

export type BoundCall<Methods extends UnaryMethod> =
  <M extends Methods>(method: M, request: WireInput<M>) => Promise<WireOutput<M>>;

export interface UnaryTransport {
  activeChannel(): object;
  isCurrent(channel: object): boolean;
  unary<M extends UnaryMethod>(method: M, request: WireInput<M>, channel?: object, timeoutMs?: number): Promise<WireOutput<M>>;
}

export type Channel = ReturnType<typeof createTelegramChannel>;
export type PendingCalls = Set<{ cancel(): void }>;
export type CatalogStream = 'streamRules' | 'streamCaptureScenarios';
export type ResponseStream = CatalogStream | 'streamMatch';
export type TransportRequest = WireInput<UnaryMethod>;
export type ReadRequest = WireInput<'listRules'> & WireInput<'listMatches'> & WireInput<'listCaptureScenarios'>;
export interface CallDriver {
  invoke(name: UnaryMethod, request: TransportRequest, deadline: number): Promise<unknown>;
  readMatches(request: ReadRequest, deadline: number): Promise<WireOutput<'streamMatch'>>;
  readCatalog(name: CatalogStream, request: ReadRequest, deadline: number): Promise<WireOutput<CatalogStream>>;
}
export type PageReader = (send: (input: ReadRequest) => Promise<unknown>, request: ReadRequest, deadline: number) => Promise<unknown>;
export type ChannelCall = <M extends UnaryMethod>(method: M, request: WireInput<M>, timeoutMs?: number) => Promise<WireOutput<M>>;
