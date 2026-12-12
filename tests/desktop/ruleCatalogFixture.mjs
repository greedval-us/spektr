import grpc from '@grpc/grpc-js';

export function ruleCatalogHandlers(token) {
  const rules = [];
  const collections = [];
  let nextPhraseId = 1;
  let nextCollectionId = 1;
  let revision = 0;
  let concurrentEdit = true;
  const nextVersion = () => String(++revision);

  function authenticated(handler) {
    return (call, done) => {
      if (call.metadata.get('authorization')[0] !== 'Bearer ' + token) {
        return done({ code: grpc.status.UNAUTHENTICATED });
      }
      handler(call.request, done);
    };
  }

  return {
    listRules: authenticated(({ offset = 0, limit = 25, collectionId }, done) => {
      const rows = rules.filter(row => !collectionId || row.collectionId === collectionId);
      done(null, { rules: rows.slice(offset, offset + limit), total: rows.length, collections });
    }),
    saveRule: authenticated((request, done) => {
      const { id, kind, value, priority, comment, collectionId } = request;
      const existing = rules.find(row => row.kind === kind && row.id === id);
      if (id && !existing) return done({ code: grpc.status.NOT_FOUND });
      if (existing && concurrentEdit && kind === 'phrase') {
        // A second client changes the priority while the first form is open.
        concurrentEdit = false;
        existing.priority = 9;
        existing.version = nextVersion();
      }
      if (existing && request.version !== existing.version) return done({ code: grpc.status.ABORTED });
      if (rules.some(row => row !== existing && row.kind === kind &&
        row.value.toLowerCase().normalize('NFC') === value.toLowerCase().normalize('NFC'))) {
        return done({ code: grpc.status.ALREADY_EXISTS });
      }
      const key = kind === 'sender' ? value : existing?.id ?? String(nextPhraseId++);
      const row = { id: key, kind, value, priority, comment, collectionId, enabled: true, version: nextVersion() };
      if (existing) Object.assign(existing, row);
      else rules.push(row);
      done(null, {});
    }),
    deleteRule: authenticated(({ id, kind, version }, done) => {
      const index = rules.findIndex(row => row.kind === kind && row.id === id);
      if (index < 0) return done({ code: grpc.status.NOT_FOUND });
      if (rules[index].version !== version) return done({ code: grpc.status.ABORTED });
      rules.splice(index, 1);
      done(null, {});
    }),
    saveCollection: authenticated(({ id, name, version }, done) => {
      if (id) {
        const existing = collections.find(row => row.id === id);
        if (!existing) return done({ code: grpc.status.NOT_FOUND });
        if (existing.version !== version) return done({ code: grpc.status.ABORTED });
        existing.version = nextVersion();
        existing.name = name;
      } else {
        collections.push({ id: String(nextCollectionId++), name, version: nextVersion() });
      }
      done(null, {});
    }),
    deleteCollection: authenticated(({ id, version }, done) => {
      const index = collections.findIndex(row => row.id === id);
      if (index < 0) return done({ code: grpc.status.NOT_FOUND });
      if (collections[index].version !== version) return done({ code: grpc.status.ABORTED });
      collections.splice(index, 1);
      for (const row of rules) {
        if (row.collectionId === id) Object.assign(row, { collectionId: '', version: nextVersion() });
      }
      done(null, {});
    }),
  };
}
