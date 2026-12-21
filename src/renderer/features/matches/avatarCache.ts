import type { InjectionKey } from 'vue';
import type { MatchesApi, Observation } from '../../api/types.ts';

export const avatarCacheKey: InjectionKey<AvatarCache> = Symbol('match avatars');
export const avatarOriginKey: InjectionKey<() => Pick<Observation, 'account' | 'avatarSession' | 'id'>> = Symbol('match origin');

type Entry = { result: Promise<Blob | undefined>; expires: number; revision: string };

// An unversioned feed lookup and the corresponding versioned conversation photo
// share one entry, scoped to the account and its Telegram identity.
export class AvatarCache {
  private readonly entries = new Map<string, Entry>();
  private readonly api;

  constructor(api: Pick<MatchesApi, 'readAvatar'>) {
    this.api = api;
  }

  get(key: string, origin: Pick<Observation, 'account' | 'avatarSession' | 'id'>): Promise<Blob | undefined> {
    const [sender, revision = '0'] = key.split('/');
    const scope = JSON.stringify([origin.account, origin.avatarSession || 'match-' + origin.id, sender]);
    const cached = this.entries.get(scope);
    if (cached && cached.expires > Date.now() && (revision === '0' || cached.revision === revision)) {
      this.entries.delete(scope);
      this.entries.set(scope, cached);
      return cached.result;
    }
    if (cached && !cached.revision && revision !== '0') {
      return cached.result.then(photo => cached.revision === revision ? photo : this.get(key, origin));
    }
    const entry: Entry = { result: Promise.resolve(undefined), expires: Infinity, revision: revision === '0' ? '' : revision };
    entry.result = this.load(origin.id, key, entry);
    this.entries.delete(scope);
    this.entries.set(scope, entry);
    if (this.entries.size > 256) this.entries.delete(this.entries.keys().next().value!);
    return entry.result;
  }

  private async load(id: string, key: string, entry: Entry) {
    try {
      const { base64, avatarKey } = await this.api.readAvatar({ id, key });
      if (avatarKey) entry.revision = avatarKey.split('/')[1] ?? '0';
      if (base64) {
        const photo = new Blob([Uint8Array.from(atob(base64), char => char.charCodeAt(0))], { type: 'image/jpeg' });
        entry.expires = Date.now() + 300000;
        return photo;
      }
    } catch {
      // Leave initials visible and back off before retrying this sender.
    } finally {
      if (!entry.revision) entry.revision = '0';
    }
    entry.expires = Date.now() + 60000;
  }
}

export function avatarInitials(name: string) {
  return name.trim().split(/\s+/u).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
}

export function avatarTone(identity: string) {
  return Array.from(identity).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 6, 0);
}
