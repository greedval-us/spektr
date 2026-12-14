// @ts-check
/** @import { UnaryTransport, WireInput, WireOutput } from './wire.ts' */
/** @import { Rule, Observation, MatchPage, RulePage as RuleReply } from '../../shared/desktop.ts' */
import grpc from '@grpc/grpc-js';
import { matchKinds } from '../../shared/config/telegram.js';
import { rpcError } from './errors.js';

/** @typedef {Pick<UnaryTransport, 'activeChannel' | 'unary'>} DirectoryTransport */
/** @typedef {WireOutput<'listRules'> & {rules: Rule[]}} RulePage */
/** @typedef {WireOutput<'listMatches'> & {items: Observation[]}} FeedPage */
/** @typedef {WireOutput<'listRules' | 'listMatches'>} DirectoryPage */

/** @param {{kind: string, version?: string}} row @param {'listMatches' | 'listRules'} method */
function checkRuleKind(row, method) {
  // Legacy, read-only records may have an empty kind. Never infer the key
  // of an editable rule, since IDs can overlap between kinds.
  if (row.kind === '' && !row.version) row.kind = 'phrase';
  if (row.kind !== 'phrase' && row.kind !== 'sender') throw rpcError(grpc.status.DATA_LOSS, method);
}

/** @param {DirectoryPage} page @returns {asserts page is RulePage | FeedPage} */
function checkKinds(page) {
  if ('rules' in page) {
    for (const rule of page.rules) checkRuleKind(rule, 'listRules');
    return;
  }
  for (const item of page.items) {
    if (item.review === null) Reflect.deleteProperty(item, 'review');
    if (item.kind === '') item.kind = item.commentUrl ? matchKinds.comment : matchKinds.message;
    if (!Object.hasOwn(matchKinds, item.kind)) throw rpcError(grpc.status.DATA_LOSS, 'listMatches');
    for (const reason of item.reasons) checkRuleKind(reason, 'listMatches');
  }
}

// Directory versions are opaque to the client and scoped to one service and channel.
// A concurrent read may replace the cache while this request is in flight.
/**
 * @overload
 * @param {'listRules'} method
 * @param {DirectoryTransport} transport
 * @returns {(request: WireInput<'listRules'>, rendererVersion?: string) => Promise<RuleReply>}
 */
/**
 * @overload
 * @param {'listMatches'} method
 * @param {DirectoryTransport} transport
 * @returns {(request: WireInput<'listMatches'>, rendererVersion?: string) => Promise<MatchPage>}
 */
/**
 * @param {'listRules' | 'listMatches'} method
 * @param {DirectoryTransport} transport
 */
export function createDirectoryReader(method, { activeChannel, unary }) {
  /** @type {WeakMap<object, {version: string, collections: DirectoryPage['collections']}>} */
  const directories = new WeakMap();
  /**
   * @param {WireInput<typeof method>} request
   * @param {string} [rendererVersion]
   * @returns {Promise<RuleReply | MatchPage>}
   */
  return async function read(request, rendererVersion) {
    const channel = activeChannel();
    const previous = directories.get(channel);
    const page = await unary(method, { ...request, knownCollectionsVersion: previous?.version ?? '' }, channel);
    checkKinds(page);
    const version = page.collectionsVersion;
    if (!version) {
      directories.delete(channel);
      return page;
    }
    if (previous?.version === version) {
      // Only skip IPC when the renderer applied this exact snapshot too.
      // A stale read or a renderer reset can leave only main's cache populated.
      if (rendererVersion === version) return { ...page, collectionsVersion: version, collections: null };
      page.collections = previous.collections;
      return page;
    }
    directories.set(channel, { version, collections: page.collections });
    return page;
  };
}
