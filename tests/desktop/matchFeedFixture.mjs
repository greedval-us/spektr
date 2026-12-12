import assert from 'node:assert/strict';

export function matchFeedHandlers(token) {
  const post = { id: '41', account: 'reader', chatTitle: 'Городской канал', sender: 'Редактор',
    text: 'Встреча в библиотеке', sentAt: '2026-12-08T16:00:00Z', kind: 'message', priority: 2,
    postUrl: 'https://t.me/c/721/41', reasons: [{ kind: 'phrase', value: 'встреча', matchedText: 'Встреча',
      priority: 2, collection: 'Афиша' }] };
  const comment = { ...post, id: '55', kind: 'comment', sender: 'Ольга', text: 'Запишите меня на встречу',
    priority: 8, commentUrl: post.postUrl + '?comment=55', reasons: [
      { kind: 'phrase', value: 'встреча', matchedText: 'встречу', priority: 2, collection: 'Афиша' },
      { kind: 'sender', value: '90555', matchedText: '90555', priority: 8, collection: 'Контакты' },
    ] };
  const older = { ...post, id: '22', text: 'Встреча в мае',
    reasons: Array.from({ length: 7 }, (_, index) => ({ ...post.reasons[0], comment: String(index) })) };
  let published = false;
  const viewed = new Set();
  const unread = () => ({ count: String((published ? [comment, post, older] : [post, older])
    .filter(row => !viewed.has(row.id)).length) });
  const authorize = call => assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
  return {
    getMatchUnreadCount(call, done) {
      authorize(call);
      done(null, unread());
    },
    markMatchesViewed(call, done) {
      authorize(call);
      for (const id of call.request.ids) viewed.add(id);
      done(null, unread());
    },
    listMatches(call, done) {
      authorize(call);
      const { request } = call;
      const matches = row =>
      (!request.kind || row.kind === request.kind) &&
      (!request.search || row.text.toLowerCase().includes(request.search.toLowerCase())) &&
      row.reasons.some(reason => (!request.collection || request.collection === reason.collection) &&
        reason.priority >= Number(request.minPriority || 0));
      const candidates = request.beforeId ? [older] : published ? [comment, post] : [post];
      const items = candidates.filter(matches).map(row => ({ ...row, viewed: viewed.has(row.id) }));
      const nextBeforeId = !request.beforeId && matches(older) ? '41' : '';
      published = true;
      done(null, { collections: ['Афиша', 'Контакты'], items, nextBeforeId });
    },
  };
}
