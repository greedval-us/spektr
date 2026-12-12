export type Cursor = { beforeId?: string; limit?: number };
export type EmptyReply = Record<string, never>;
export type Identity = { id: string; version: string };
export type SaveIdentity = Identity | { id?: ''; version?: '' };

// A null directory confirms the caller's version. An empty array clears the directory.
export type Directory<T> = { collections: T[]; collectionsVersion?: string }
  | { collections: null; collectionsVersion: string };
