import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';

const proto = fileURLToPath(new URL('../../../proto/spektr/v1/client_access.proto', import.meta.url));
const loaded = /** @type {grpc.GrpcObject & import('../../../.cache/grpc/client_access.js').ProtoGrpcType} */ (
  grpc.loadPackageDefinition(loader.loadSync(proto, { defaults: true })));
const { Latest, Download } = loaded.spektr.v1.ClientUpdates.service;

/** @param {grpc.Client} client @param {grpc.Metadata} metadata @param {import('./wire.ts').PendingCalls} calls */
export function updateSource(client, metadata, calls) {
  return {
    /** @param {string} variant @returns {Promise<import('../../../.cache/grpc/spektr/v1/SignedRelease.js').SignedRelease__Output>} */
    latest(variant) {
      return new Promise((resolve, reject) => {
        const call = client.makeUnaryRequest(Latest.path, Latest.requestSerialize, Latest.responseDeserialize,
          { variant }, metadata, { deadline: Date.now() + 15000 }, (error, reply) => {
            calls.delete(call);
            if (error || !reply) reject(error);
            else resolve(reply);
          });
        calls.add(call);
      });
    },
    /** @param {{variant: string, version: string}} release @returns {AsyncGenerator<Buffer>} */
    async *download({ variant, version }) {
      const call = client.makeServerStreamRequest(Download.path, Download.requestSerialize, Download.responseDeserialize,
        { variant, version }, metadata, { deadline: Date.now() + 1800000 });
      calls.add(call);
      try {
        for await (const chunk of /** @type {AsyncIterable<{data: Buffer}>} */ (call)) yield chunk.data;
      } finally {
        calls.delete(call);
        call.cancel();
      }
    },
  };
}
