import assert from 'node:assert/strict';
import grpc from '@grpc/grpc-js';

export function matchFeedHandlers(token) {
  const post = { id: '41', account: 'reader', chatTitle: 'Городской канал', chatKind: 'channel', sender: 'Редактор',
    text: 'Встреча в библиотеке', detectedAt: '2026-12-09T12:34:56Z', sentAt: '2026-12-08T16:00:00Z', kind: 'message', priority: 2,
    postUrl: 'https://t.me/c/721/41', reasons: [{ kind: 'phrase', value: 'встреча', matchedText: 'Встреча',
      priority: 2, collection: 'Афиша' }] };
  const comment = { ...post, id: '55', avatarSession: '99', avatarSender: '90555',
    author: { senderId: '90555', username: 'olga_city', senderKind: 'user', messageId: '77' }, kind: 'comment', sender: 'Ольга', text: 'Запишите меня на встречу. До встречи!',
    priority: 8, commentUrl: post.postUrl + '?comment=55', reasons: [
      { kind: 'phrase', value: 'встреча', matchedText: 'встречу', priority: 2, collection: 'Афиша' },
      { kind: 'sender', value: '90555', matchedText: '90555', priority: 8, collection: 'Контакты' },
    ] };
  const older = { ...post, id: '22', chatKind: 'supergroup', chatTitle: 'Городской чат',
    text: 'Встреча в мае. ' + 'Длинное сообщение. '.repeat(25) + 'Конец сообщения.',
    reasons: Array.from({ length: 7 }, (_, index) => ({ ...post.reasons[0], comment: String(index) })) };
  let published = false;
  let missingMessageReturned = false;
  const linkFailures = [grpc.status.NOT_FOUND, grpc.status.PERMISSION_DENIED];
  let favorite = false;
  const viewed = new Set();
  const unread = () => ({ count: String((published ? [comment, post, older] : [post, older])
    .filter(row => !viewed.has(row.id)).length) });
  const authorize = call => assert.deepEqual(call.metadata.get('authorization'), ['Bearer ' + token]);
  return {
    readAvatar(call, done) {
      authorize(call);
      assert.equal(call.request.key, '90555/0');
      done(null, { avatarKey: '90555/111', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' });
    },
    resolveMatchLink(call, done) {
      authorize(call);
      assert.equal(call.request.id, '55');
      const code = linkFailures.shift();
      if (code) return done({ code, details: 'private peer details' });
      const url = 'https://t.me/city_news/41';
      done(null, { url: call.request.kind === 'post' ? url : url + '?comment=77' });
    },
    readConversation(call, done) {
      authorize(call);
      if (call.request.id === '41') {
        if (missingMessageReturned) return done({ code: grpc.status.PERMISSION_DENIED, details: 'private' });
        missingMessageReturned = true;
        return done(null, { anchor: 41, items: [{ id: 42, text: 'Соседнее сообщение' }] });
      }
      if (call.request.id === '22') {
        return done(null, { anchor: 22, items: [
          { id: 21, sender: 'Мария', text: 'Когда встречаемся?', date: 1699999960 },
          { id: 22, sender: 'Ирина', reply: 21, text: older.text, date: 1700000000 },
          { id: 23, sender: 'Андрей', text: 'Спасибо!', date: 1700000020 },
        ] });
      }
      assert.equal(call.request.id, '55');
      const item = { id: 77, avatarKey: '90555/111', senderId: '90555', username: 'olga_city', senderKind: 'user', text: comment.text, sender: comment.sender, date: 1700000000 };
      const original = { ...item, id: 70, avatarKey: '', sender: post.sender, senderId: '-100721', username: '',
        text: post.text + '\n\n' + 'Присоединяйтесь к обсуждению программы. '.repeat(62) };
      const neighbour = { id: 76, sender: 'Анна', date: item.date - 30, text: 'Когда откроется читальный зал?' };
      done(null, { anchor: 77, discussion: true, chatTitle: 'Чат городской библиотеки',
        items: call.request.wholeChat ? [neighbour, item] : [original, { ...item, reply: 70 }],
        ...(!call.request.wholeChat && { post: original }) });
    },
    previewRules(call, done) {
      authorize(call);
      assert.equal(call.request.text, 'Встреча');
      done(null, { total: 1, reasons: post.reasons });
    },
    saveReview(call, done) {
      authorize(call);
      assert.equal(call.request.id, '55');
      favorite = call.request.favorite;
      done(null, {});
    },
    listPriorities(call, done) {
      authorize(call);
      done(null, { priorities: [8, 2, 0] });
    },
    readMatchAlerts(call, done) {
      authorize(call);
      if (!call.request.afterId) return done(null, { lastId: '77' });
      done(null, { lastId: '78', priorities: [8, 2, 8] });
    },
    getActivity(call, done) {
      authorize(call);
      done(null, { settings: { alerts: true, errors: true, revision: '0' }, backupState: 'idle' });
    },
    getFilteredMatchUnreadCount(call, done) {
      authorize(call);
      const { search, kind, collections, minPriority } = call.request;
      const rows = [comment, post, older].filter(row => !viewed.has(row.id) &&
        (!kind || row.kind === kind) && row.text.toLowerCase().includes(search.toLowerCase()) &&
        row.reasons.some(reason => (!collections?.length || collections.includes(reason.collection)) &&
          reason.priority >= Number(minPriority || 0)));
      done(null, { count: String(rows.length) });
    },
    getMatchUnreadCount(call, done) {
      authorize(call);
      done(null, unread());
    },
    markFilteredMatchesViewed(call, done) {
      authorize(call);
      assert.equal(call.request.search, 'длинное');
      assert.equal(call.request.unreadOnly, true);
      assert.equal(call.request.beforeId || '', '');
      assert.equal(call.request.limit || 0, 0);
      assert.ok(call.request.review);
      viewed.add(older.id);
      done(null, {});
    },
    markMatchesUnread(call, done) {
      authorize(call);
      assert.deepEqual(call.request.ids, ['55']);
      viewed.delete('55');
      done(null, unread());
    },
    markMatchesViewed(call, done) {
      authorize(call);
      assert.equal(call.request.ids.length, 1);
      assert.ok(['55', '41'].includes(call.request.ids[0]));
      for (const id of call.request.ids) viewed.add(id);
      done(null, unread());
    },
    listMatches(call, done) {
      authorize(call);
      const { request } = call;
      const senderId = request.review?.senderId;
      const matches = row =>
      (!senderId || senderId === row.author?.senderId) &&
      (!request.unreadOnly || !viewed.has(row.id)) &&
      (!request.kind || row.kind === request.kind) &&
      (!request.search || row.text.toLowerCase().includes(request.search.toLowerCase())) &&
      row.reasons.some(reason => (!request.collections?.length || request.collections.includes(reason.collection)) &&
        reason.priority >= Number(request.minPriority || 0));
      const otherGroup = { ...comment, id: '54', account: 'another', chatTitle: 'Другая группа', avatarSender: '' };
      const candidates = request.unreadOnly ? [comment, post, older] : senderId ? [comment, otherGroup, post] : request.beforeId ? [older] : published ? [comment, post] : [post];
      const items = candidates.filter(matches).map(row => ({ ...row, viewed: viewed.has(row.id) }));
      if (request.sortBy === 'priority' && request.ascending) items.sort((a, b) => a.priority - b.priority);
      if (request.review) for (const row of items) row.review = {
        entry: { id: row.id, status: 'new', favorite: row.id === '55' && favorite, revision: '0' },
      };
      const nextBeforeId = !request.unreadOnly && !request.beforeId && matches(older) ? '41' : '';
      published = true;
      const collections = ['Афиша', 'Контакты', ...Array.from({ length: 10 }, (_, i) => 'Отдел ' + i), 'Проекты'];
      done(null, { collections, items, nextBeforeId });
    },
  };
}
