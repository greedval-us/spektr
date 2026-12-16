import type { RuleCollection__Output as Collection } from '../../../.cache/grpc/spektr/v1/RuleCollection.js';
import type { Directory, EmptyReply, Identity, SaveIdentity } from './common.ts';
import type { DictionaryState__Output as DictionaryState } from '../../../.cache/grpc/spektr/v1/DictionaryState.js';
import type { DictionarySnapshot, Entry } from '../contracts/vocabulary.ts';

export type { Collection, DictionaryState };

export type RuleInput = { kind: 'phrase' | 'sender'; value: string; priority: number; comment?: string; collectionId?: string };
export type Rule = Required<RuleInput> & Identity & { enabled: boolean };

export type RulePage = { rules: Rule[]; total: number; nextCursor?: string } & Directory<Collection>;

export interface RulesApi {
  getDictionary(): Promise<DictionaryState>;
  saveDictionaryEntry(input: Entry & { revision: string; remove: boolean }): Promise<DictionaryState>;
  dictionarySnapshot(known: string): Promise<(DictionarySnapshot & { stamp: string }) | null>;
  listPriorities(input: { offset: number }): Promise<{ priorities: number[]; more: boolean }>;
  listRules(query?: { cursor?: string; offset?: number; limit?: number; collectionId?: string;
    knownCollectionsVersion?: string }): Promise<RulePage>;
  saveRule(input: RuleInput & SaveIdentity): Promise<EmptyReply>;
  deleteRule(input: Identity & Pick<Rule, 'kind'>): Promise<EmptyReply>;
  importRules(input: { rules: Omit<RuleInput, 'collectionId'>[]; collectionId?: string }): Promise<{
    added: number; duplicates: number; failedRule: number; error: string;
  }>;
  saveCollection(input: SaveIdentity & { name: string }): Promise<EmptyReply>;
  deleteCollection(input: Identity): Promise<EmptyReply>;
}
