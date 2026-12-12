import type { status } from '@grpc/grpc-js';

export type RpcErrorCode = Exclude<keyof typeof status, 'OK'>;
export type RpcReply<T> = { state: T } | { error: string; code: RpcErrorCode };
