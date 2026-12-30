import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { monitoringPageSize, sessionListPageSize, targetFailurePageSize } from '../../src/renderer/config/workspace.js';
import { TELEGRAM_LIMIT } from '../../src/shared/config/telegram.js';
import { checkSessionTargets } from './sessionTargets.mjs';
import { checkSessionErrors, journalFixture } from './sessionErrors.mjs';
import { accessFixture, checkGroupAccess } from './groupAccess.mjs';
import { checkGroupActions } from './groupActions.mjs';
import { checkSessionDelete } from './sessionDelete.mjs';
import { checkSessionCleanup, cleanupFixture } from './sessionCleanup.mjs';
import { addTestClientAccess, approvalCode } from './clientAccess.mjs';

const proto = fileURLToPath(new URL('../../proto/spektr/v1/telegram_sessions.proto', import.meta.url));
const { TelegramSessions } = grpc.loadPackageDefinition(loader.loadSync(proto)).spektr.v1;

export async function checkTelegram({ click, evaluate, settle, waitForPage, resizeTo, press, pressEscape }) {
  const server = new grpc.Server();
  const access = accessFixture();
  const devices = addTestClientAccess(server, 'ui-test');
  const sessions = [
    { accountName: 'archive', userId: '84', connected: false, acceptsJoins: false, joinedCount: 1 },
    { accountName: 'empty', userId: '85', connected: false, acceptsJoins: false, joinedCount: 0 },
    { accountName: 'unsynced', connected: false, acceptsJoins: false },
    { accountName: 'retired', connected: false, acceptsJoins: false, joinedCount: 2, revision: 'retired-v1' },
  ];
  const existingChats = Array.from({ length: 26 }, (_, i) => ({
    chatId: String(-1001 - i), title: 'Группа до подключения ' + i, username: '', kind: 'group', readingState: 'current',
  }));
  const archivedChannel = { chatId: '-202', title: 'Канал в архиве', username: 'archive_news', kind: 'channel' };
  const detailRequests = [];
  let scenario;
  const targets = Array.from({ length: 26 }, (_, index) => ({
    id: String(26 - index), reference: '@channel' + (26 - index), status: 'pending',
  }));
  const submissions = [];
  const sessionList = new EventEmitter();
  let cancelledLogin = false;
  let nextTargetId = targets.length + 1;
  const cleanup = cleanupFixture(sessions);
  const deletions = [];
  const targetDeletes = [];
  const targetRetries = [];
  let sourceMode = 'all';
  let recovering = 0;
  const journal = journalFixture();
  server.addService(TelegramSessions.service, {
    ...cleanup.handlers,
    listSessionErrors: journal.list,
    leaveMembershipChecked(call, done) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
      targetDeletes.push(call.request);
      assert.deepEqual(call.request, { accountName: 'desktop', chatId: '-1002', expectedUserId: '42' });
      const index = existingChats.findIndex(chat => chat.chatId === call.request.chatId);
      assert.notEqual(index, -1);
      existingChats.splice(index, 1);
      sessions.find(session => session.accountName === 'desktop').joinedCount = existingChats.length;
      done(null, { id: '101', status: 'removed' });
    },
    deleteTarget(call, done) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
      targetDeletes.push(call.request);
      const index = targets.findIndex(row => row.id === call.request.id);
      assert.notEqual(index, -1);
      if (call.request.id === '27') {
        assert.equal(call.request.expectedAccountName, 'archive');
        assert.equal(call.request.expectedChatId, '-202');
        Object.assign(targets[index], { status: 'removing', failureReason: '' });
        return done(null, { id: '27', status: 'removing' });
      }
      assert.ok(['28', '59', '56'].includes(call.request.id));
      assert.equal(call.request.expectedAccountName, '');
      assert.equal(call.request.expectedChatId, '');
      targets.splice(index, 1);
      done(null, { id: call.request.id, status: 'removed' });
    },
    retryTarget(call, done) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
      const target = targets.find(row => row.id === call.request.id);
      assert.equal(target.status, 'failed');
      targetRetries.push(target.id);
      Object.assign(target, { status: 'pending', failureReason: '', attemptCount: 0, nextAttemptAt: '' });
      done(null, target);
    },
    deleteSessionChecked(call, done) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
      assert.equal(call.request.expectedRevision, 'retired-v1');
      const { accountName } = call.request;
      deletions.push(accountName);
      const index = sessions.findIndex(session => session.accountName === accountName);
      if (index < 0) return done({ code: grpc.status.NOT_FOUND });
      if (sessions[index].connected) return done({ code: grpc.status.FAILED_PRECONDITION });
      assert.equal(accountName, 'retired');
      sessions.splice(index, 1);
      targets.unshift({ id: String(nextTargetId++), reference: '@handover_news', status: 'pending' });
      targets.unshift({ id: String(nextTargetId++), reference: 'Закрытый клуб', chatId: '-7979', status: 'needs_invite' });
      done(null, { accountName, queuedCount: 1, coveredCount: 0, needsInviteCount: 1 });
    },
    listSessions(call, done) {
      if (call.metadata.get('authorization')[0] !== 'Bearer ui-test') {
        return done({ code: grpc.status.UNAUTHENTICATED, details: 'Invalid credentials' });
      }
      const respond = () => done(null, { sessions });
      if (!sessionList.emit('hold-next-response', respond)) respond();
    },
    connectSession({ request }, done) {
      assert.equal(request.accountName, 'archive');
      const archive = sessions.find(session => session.accountName === request.accountName);
      archive.connected = true;
      done(null, { accountName: archive.accountName, userId: archive.userId });
    },
    getActivity(call, done) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
      done(null, { alerts: [], audit: [], settings: {}, backupOnline: false });
    },
    listMonitoring(call, done) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
      if (call.request.unavailableFilter) return done(null, access.list(call.request));
      const sources = Array.from({ length: monitoringPageSize + 1 }, (_, index) => ({
        accountName: 'desktop', userId: '42', chatId: String(-1001 - index),
        title: 'Проверка мониторинга ' + index, mode: sourceMode, state: 'lagging', revision: '0', pending: 1,
      }));
      Object.assign(sources[0], { exhausted: 13 - recovering, recovering, pending: 1 + recovering,
        commentsState: 'lagging', discussion: { lagSeconds: 175339, checkedAt: '2026-12-23T12:42:44Z',
          latestAt: '2026-12-23T12:42:44Z', cursorAt: '2026-12-21T12:00:25Z', pages: 17, behind: true },
        dueReplies: recovering ? 12 : 0, replyReasons: { transient: 1, unknown: 13 } });
      Object.assign(sources[2], { historyBoundary:{boundaryReason:'empty_page',retryAt:'1800000000000'}, collectionState:'boundary_unresolved', state:'current', commentsState:'recovering',
        commentLatency: { count: 4, p50Ms: 0, p95Ms: 1200 }, sessionCommentLatency: { count: 13, p50Ms: 600, p95Ms: 23000 },
        discussion:{ boundaryReason:'empty', retryAt:'1800000000000', behind:true, pages:1,
          recentCheckedAt:'2026-12-23T12:42:44Z', freshLagSeconds:21 } });
      Object.assign(sources[3], { collectionState:'review', state:'current', exhausted:3, pending:0 });
      Object.assign(sources[4], { state: 'archived', collectionState: 'archived', accessStatus: 'archived',
        historyBoundary: { boundaryReason: 'empty_page', retryAt: '1800000000000' },
        archivedReplies: 5, pending: 0, replyReasons: { access: 5 } });
      Object.assign(sources[5], { state: 'current', collectionState: 'retrying', pending: 2, reviewWaitReplies: 2,
        missingRoots: 1, dependentReplies: 2, archivedReplies: 0, protectedReplies: 1, beforeJoinReplies: 1,
        replyReasons: { root_missing: 2, root_restricted: 1, before_join: 1 } });
      Object.assign(sources[6], { state: 'unavailable', accessStatus: 'membership_missing', replyReasons: { access: 1 },
        recovering: 1, dueReplies: 1, nextReplyAt: '2026-12-24T12:42:44Z' });
      Object.assign(sources[7], { title: '', state: 'protected', collectionState: 'protected',
        pending: 0, exhausted: 1, replyReasons: { root_restricted: 1 } });
      Object.assign(sources[monitoringPageSize], { state: 'visitor', exhausted: 1,
        nextReplyAt: '2026-12-24T12:42:44Z', replyReasons: { missing: 2 } });
      if (sourceMode === 'all') Object.assign(sources[1], { accessStatus: 'awaiting_approval',
        exhausted: 3, replyReasons: { unresolved: 4 } });
      if (call.request.search) return done(null, { total: 1, sources: sources.slice(0, 1),
        performance: { overdueReplies: 2 } });
      const writes = call.request.offset ? undefined : {
        captures: { paused: true, pendingRows: 96, pendingBytes: '1572864', committedRows: '235', batches: '8', lastBatchMs: 57 },
        replies: { pendingRows: 9, committedRows: '129' },
      };
      done(null, { accessRegistry: true, total: sources.length, pending: sources.length, sources: sources.slice(call.request.offset), writes,
        performance: { commentWindowDays: 7, overdueReplies: 113, overdueWithoutMembership: call.request.offset ? 0 : 106,
          activeReplies: 540, archivedReplies: call.request.offset ? 71 : 65, awaitingApprovalReplies: 35, unavailableReplies: 6,
          unavailableMessages: call.request.offset ? 0 : 17,
          ...(!call.request.offset && { protectedReplies: 4, beforeJoinReplies: 2, reviewWaitReplies: 18,
            cpuPercent: 53, deliveryWidth: 4, onTimeComments: 51, measuredComments: 54,
            freshComments: { count: 51, onTime: 50, p95Ms: 113000, p99Ms: 300001, maximumMs: 300001 },
            commentDelivery: { count: 50, onTime: 49, activeThreads: 12, maximumMs: 1800001,
              fromAt: '2026-12-23T10:30:00Z', untilAt: '2026-12-23T11:30:00Z',
              late5m: { waiting: 1, unchecked: 3, unknown: 2 }, late30m: { unknown: 1 } },
            discussionCoverage: {
              averageResponseMs: 68, averageCheckIntervalMs: 240000, maximumCheckIntervalMs: 630000, unchecked1800s: 0,
              total: 33, withoutCounters: 15, withoutNotifications: 22, unchecked3m: 12, unchecked5m: 7, unchecked10m: 4, unchecked15m: 0,
              unchecked180s: 11, unchecked210s: 10, unchecked240s: 8, unchecked300s: 6, oldestUncheckedSeconds: 710,
              atRisk: 13, sweepSeconds: 345, capacity: 27, risks: ['overdue', 'queue', 'insufficient_capacity'],
              requests5m: 17, checks5m: 6, discussionRequests5m: 14, freshChecks5m: 5,
              checks: 10, discussionRequests: 23, requestsPerCheck: 2.3, cacheHits: 7, requests: 31, queuedRequests: 28,
              averageQueueMs: 655.283, queueBusyPercent: 85.624, observedSeconds: 1200,
            },
            comments5m: { count: 6, p50Ms: 22000, p90Ms: 42000, p95Ms: 42000, maximumMs: 42000, sampledAt: '2026-12-23T12:42:44Z' },
            comments24h: { count: 410, p50Ms: 56000, p90Ms: 130000, p95Ms: 177000, maximumMs: 900000, sampledAt: '2026-12-23T12:42:44Z' },
            delayed5m: 8, delayed15m: 3, delayed30m: 0, backlogDelta: -7, recoverySeconds: 5060,
            missingRoots: 8, dependentReplies: 27, membershipMissingReplies: 3 }),
          pausedReplies: 0, exhaustedReplies: 13, overdueHolds:5, reviews:325, comments:{count:51,p50Ms:31000,p90Ms:91000,p95Ms:115000,
          maximumMs:145000,sampledAt:'2026-12-23T12:42:44Z'}} });
    },
    listDeferredReplies(call, done) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
      assert.equal(call.request.accountName, 'desktop');
      assert.equal(call.request.userId, '42');
      if (call.request.chatId === '-1006') return done(null, { items: [
        { messageId: 67, parentId: 33, rootId: 33, relatedReplies: 2, reason: 'root_missing', attempts: 8,
          queueState: 'review_wait', reviewAfter: '2026-12-24T12:42:44Z', retryAt: '2026-12-23T12:42:44Z' },
        { messageId: 68, reason: 'root_restricted', queueState: 'archived_protected', stage: 'root', result: 'protected' },
        { messageId: 69, reason: 'before_join', queueState: 'archived_before_join' },
        { messageId: 70, reason: 'missing', stage: 'message', result: 'message_unverified' },
      ] });
      const next = call.request.afterId === 61;
      done(null, { hasMore: !next, items: [{ messageId: next ? 62 : 61, parentId: 40, rootId: 30,
        retryAt: '2026-12-23T12:42:44Z',
        queueState: call.request.chatId === '-1005' ? 'archived' : next || recovering ? 'active' : undefined,
        reason: 'access', disposition: 'blocked', stage: 'discussion', result: 'denied', rpc: 'CHANNEL_PRIVATE', attempts: 2 }] });
    },
    controlSource(call, done) {
      assert.deepEqual(call.metadata.get('authorization'), ['Bearer ui-test']);
      if (call.request.chatId === '-901') return done(null, access.control(call.request));
      assert.equal(call.request.chatId, '-1001');
      assert.ok(['check', 'comments', 'retry'].includes(call.request.action));
      if (call.request.action === 'retry') recovering = 13;
      if (call.request.action === 'comments') sourceMode = 'comments';
      done(null, {});
    },
    createSession(call) {
      let step = 0;
      let accountName;
      call.on('cancelled', () => {
        if (accountName === 'interrupted') cancelledLogin = true;
      });
      call.on('data', message => {
        if (step++ === 0) {
          accountName = message.start.accountName;
          assert.ok(['desktop', 'interrupted'].includes(accountName));
          call.write({ challenge: { kind: 'PHONE_CODE' } });
        } else if (step === 2) {
          assert.equal(message.answer.value, '00000');
          call.write({ challenge: { kind: 'PASSWORD' } });
        } else {
          assert.equal(message.answer.value, 'fixture-only');
          const connected = { accountName: 'desktop', userId: '42' };
          sessions.unshift({ ...connected, connected: true, acceptsJoins: true, joinedCount: existingChats.length,
            connectionState: 'online', collectionState: 'current', checkedMessages: '137', matchedMessages: '2',
            assignmentReason: 'capacity', nextAssignmentSeconds:340,
            schedulerUsagePercent: 96, schedulerSparePercent: 0, localQueueP90Ms: 25,
            freshCommentSeconds: 56, commentLagSeconds: 1600, commentEtaSeconds: 180, recoveringDiscussions: 4,
            requestWait:{count:10,p50Ms:10,p90Ms:30,p95Ms:51,maximumMs:90}, discussionChannels: 33, deferredDiscussions: 17, idleForums: 4, idleDiscussions: 9,
            rpcActivity: { minute: 3, hour: 31, day: 54, averageMs: 87, queued: 1, floodWaits: 0,
              accountGapMs: 2000, recovering: true,
              pageReads: 20, emptyPages: 5, repeatedPages: 2, cacheHits: 13,
              usage: { interactive: 12, live: 5, fresh: 16, join: 1, messages: 7, recovery: 9, maintenance: 3, background: 31, retry: 4, probes: 2, averageQueueMs: 645, sharedReads: 18 } } });
          call.write({ connected });
          call.end();
        }
      });
    },
    listTargets({ request }, done) {
      const rows = targets.filter(target => (!request.beforeId || Number(target.id) < Number(request.beforeId))
        && (!request.search || target.reference?.toLowerCase().includes(request.search.toLowerCase()))
        && (!request.status || target.status === request.status));
      const page = rows.slice(0, request.limit);
      done(null, { filtersApplied: true, targets: page, nextBeforeId: rows.length > page.length ? page.at(-1).id : '' });
    },
    listSessionTargets({ request }, done) {
      assert.equal(request.category, 'waiting');
      const statuses = ['pending', 'assigned', 'joining', 'awaiting_approval'];
      const rows = targets.filter(target => target.accountName === request.accountName && statuses.includes(target.status)
        && (!request.beforeId || Number(target.id) < Number(request.beforeId)));
      const page = rows.slice(0, request.limit);
      done(null, { targets: page, nextBeforeId: rows.length > page.length ? page.at(-1).id : '' });
    },
    listCaptureScenarios(_call, done) {
      done(null, { scenarios: scenario ? [scenario] : [], collections: [{ id: '12', name: 'Книги' }] });
    },
    saveCaptureScenario({ request }, done) {
      assert.equal(request.collectionId, '12');
      assert.equal(request.minPriority, 4);
      if (request.id) {
        assert.equal(request.id, scenario.id);
        assert.equal(request.version, scenario.version);
        if (scenario.version === '1') {
          scenario = { ...scenario, name: 'Обновлено на сервере', version: '2' };
          return done({ code: grpc.status.ABORTED });
        }
      }
      scenario = { ...request, id: '3', usageCount: 0, version: request.id ? '3' : '1' };
      done(null, scenario);
    },
    getChatCapture({ request }, done) {
      assert.equal(request.accountName, 'desktop');
      assert.equal(request.userId, '42');
      done(null, { memberships: existingChats.filter(chat => request.chatIds.includes(chat.chatId)) });
    },
    setChatCapture({ request }, done) {
      assert.equal(request.accountName, 'desktop');
      if (request.scenarioId) {
        assert.equal(request.expectedScenarioVersion, scenario.version);
        if (scenario.version === '3') {
          scenario = { ...scenario, minPriority: 9, version: '4' };
          return done({ code: grpc.status.ABORTED });
        }
      }
      assert.equal(request.userId, '42');
      assert.deepEqual(request.expected, request.chatIds.map(chatId => {
        const chat = existingChats.find(chat => chat.chatId === chatId);
        return { chatId, paused: Boolean(chat.paused), scenarioId: chat.scenarioId || '' };
      }));
      for (const id of request.chatIds) {
        const chat = existingChats.find(chat => chat.chatId === id);
        if (request.scenarioId !== undefined) {
          chat.scenarioId = request.scenarioId;
          chat.scenarioName = request.scenarioId ? scenario.name : '';
          chat.scenarioVersion = request.scenarioId ? scenario.version : '';
        }
        if (request.paused !== undefined) chat.paused = request.paused;
      }
      scenario.usageCount = existingChats.filter(chat => chat.scenarioId === scenario.id).length;
      done(null, {});
    },
    listSessionMemberships({ request }, done) {
      if (request.accountName === 'desktop' && request.refresh) existingChats[0].title = 'Новое имя группы';
      const all = request.accountName === 'desktop' ? existingChats : request.accountName === 'archive'
        ? [archivedChannel] : [];
      const rows = all.filter(chat => (!request.beforeId || Number(chat.chatId) < Number(request.beforeId)) &&
        (!request.search || chat.title.includes(request.search)) && (!request.kind || chat.kind === request.kind) &&
        (!request.capture || (request.capture === 'paused' ? chat.paused : chat.scenarioId)));
      const memberships = rows.slice(0, request.limit);
      done(null, { memberships, nextBeforeId: rows.length > request.limit ? memberships.at(-1).chatId : '',
        snapshotUserId: sessions.find(session => session.accountName === request.accountName)?.userId,
        syncState: request.accountName === 'desktop' ? 'ready' : 'offline',
        syncedAt: request.accountName === 'unsynced' ? '' : '2026-12-08T10:00:00Z' });
    },
    getSessionMembership({ request }, done) {
      const live = request.accountName === 'desktop';
      const chats = live ? existingChats : request.accountName === 'archive' ? [archivedChannel] : [];
      const membership = chats.find(chat => chat.chatId === request.chatId);
      if (!membership) return done({ code: grpc.status.NOT_FOUND });
      detailRequests.push(request);
      done(null, {
        membership, description: live ? 'Читаем и обсуждаем книги по пятницам.' : 'Выпуски из архива.',
        participantCount: live ? 132 : 0, role: live ? 'admin' : 'member', forum: live,
        verified: !live, source: live ? 'live' : 'cached', updatedAt: '2026-12-08T10:00:00Z',
      });
    },
    addTarget({ request }, done) {
      submissions.push(request.reference);
      if (request.reference === 'invalid reference') {
        done({ code: grpc.status.INVALID_ARGUMENT, details: 'Некорректная ссылка на группу.' });
        return;
      }
      const row = { id: String(nextTargetId++), reference: request.reference, status: 'pending' };
      if (request.reference === '@archive_news') {
        Object.assign(row, { accountName: 'archive', status: 'already_member', chatId: '-202' });
      }
      targets.unshift(row);
      done(null, row);
    },
  });
  const port = await new Promise((resolve, reject) => server.bindAsync('127.0.0.1:0',
    grpc.ServerCredentials.createInsecure(), (error, bound) => error ? reject(error) : resolve(bound)));
  const health = createServer((request, response) => {
    if (request.url !== '/health' || request.method !== 'GET') return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ status: 'ok' }));
  });
  const fill = (selector, value) => evaluate(([selector, value]) => {
    const input = document.querySelector(selector);
    if (!input?.checkVisibility() || input.disabled) throw new Error(`Недоступное поле: ${selector}`);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, [selector, value]);
  async function navigate(page) {
    await click(`#app-sidebar [aria-label="${page}"]`);
    await waitForPage(page);
  }
  async function showGroupTab(tab) {
    await click('#groups-tab-' + tab);
    await settle(tab => document.getElementById('groups-tab-' + tab)?.ariaSelected === 'true' &&
      document.getElementById('groups-panel-' + tab)?.checkVisibility(), tab);
  }
  async function enterServerAddress() {
    await settle(() => document.querySelector('#server-port')?.checkVisibility() &&
      document.querySelector('[data-server-action="connect"]')?.disabled === false);
    await fill('#server-port', health.address().port);
    if (!await evaluate(() => document.querySelector('#grpc-port')?.checkVisibility())) {
      await click('#server-advanced > summary');
    }
    await fill('#grpc-port', port);
    await click('[data-server-action="connect"]');
    await settle(code => document.querySelector('#device-code')?.textContent.includes(code), approvalCode, 12000);
    assert.equal(await evaluate(() => !!document.querySelector('#grpc-token')), false);
  }
  async function disconnect() {
    await click('[data-server-action="disconnect"]');
    await settle(() => document.querySelector('[data-server-status]')?.dataset.serverStatus === 'disconnected');
  }
  function sessionScreen() {
    return evaluate(() => ({
      connection: !!document.querySelector('#server-ip, #grpc-token'),
      queue: !!document.querySelector('#groups-heading, #target-reference'),
      adminText: /TELEGRAM_API_(ID|HASH)|\.env|gRPC|PostgreSQL|После входа сервер сохранит сессию/i.test(document.querySelector('main').innerText),
    }));
  }
  try {
    health.listen(0, '127.0.0.1');
    await once(health, 'listening');
    await waitForPage('Сессии Telegram');
    await settle(() => {
      const button = document.querySelector('#new-session');
      return button?.checkVisibility() && !button.disabled;
    });
    assert.deepEqual(await sessionScreen(), { connection: false, queue: false, adminText: false });
    await click('#new-session');
    await waitForPage('Настройки');
    assert.equal(await evaluate(() => document.querySelector('#settings-tab-server').ariaSelected), 'true');
    await settle(() => document.querySelector('#server-ip')?.value === '127.0.0.1' &&
      document.querySelector('[data-server-action="connect"]')?.disabled === false);
    assert.equal(await evaluate(() => document.querySelector('#grpc-port')?.checkVisibility() ?? false), false);
    await enterServerAddress();
    await waitForPage('Настройки');
    devices.approve();
    await waitForPage('Сессии Telegram');
    await settle(() => !!document.querySelector('#session-name'));
    assert.deepEqual(await sessionScreen(), { connection: false, queue: false, adminText: false });
    await fill('#session-name', 'desktop');
    await fill('#session-phone', '+15555550123');
    await click('#session-continue');
    await settle(() => document.querySelector('#session-answer')?.inputMode === 'numeric');
    await fill('#session-answer', '00000');
    await click('#session-continue');
    await settle(() => document.querySelector('#session-answer')?.type === 'password');
    await fill('#session-answer', 'fixture-only');
    await click('#session-continue');
    await settle(() => document.querySelector('[data-session-participation="desktop"]')?.checked === true);
    await checkSessionErrors({ click, evaluate, settle, resizeTo, pressEscape }, journal);
    await click('[data-session-participation="desktop"]');
    await settle(() => document.querySelector('[data-session-participation="desktop"]')?.checked === false);
    assert.equal(sessions[0].acceptsJoins, false);
    await click('#new-session');
    await settle(() => document.activeElement.id === 'session-name');
    await click('form[aria-labelledby="session-login-heading"] button[type="button"]');
    await settle(() => !document.querySelector('#session-name') && document.activeElement.id === 'new-session');
    await click('#new-session');
    await fill('#session-name', 'interrupted');
    await fill('#session-phone', '+15555550123');
    await click('#session-continue');
    await settle(() => document.querySelector('#session-answer')?.inputMode === 'numeric');
    await navigate('Группы и каналы');
    await settle(() => document.querySelector('#groups-tab-queue')?.ariaSelected === 'true' &&
      document.querySelector('[data-target-id="26"]')?.checkVisibility() &&
      document.querySelector('#groups-panel-queue .connection-prompt button')?.innerText.trim() === 'К сессиям');
    assert.equal(cancelledLogin, true, 'При уходе со страницы незавершённый вход должен отменяться.');
    assert.equal(await evaluate(() => !!document.querySelector('#new-session, #grpc-token') ||
      !!document.querySelector('#target-reference')?.checkVisibility()), false);
    await evaluate(() => {
      const queue = document.querySelector('#groups-tab-queue');
      queue.focus();
      queue.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    await settle(() => document.activeElement.id === 'groups-tab-import' &&
      document.activeElement.ariaSelected === 'true' && document.querySelector('#target-reference')?.checkVisibility());
    assert.equal(await evaluate(() => !!document.querySelector('[data-target-id]')?.checkVisibility()), false);
    const batch = ['@archive_news', '', 'invalid reference', '   ', '@archive_news', '  https://t.me/second_channel  '];
    await fill('textarea#target-reference', batch.join('\r\n'));
    await click('#add-target');
    await settle(() => document.querySelector('#target-reference').value === 'invalid reference');
    assert.deepEqual(submissions, ['@archive_news', 'invalid reference', 'https://t.me/second_channel']);
    await navigate('Настройки');
    await navigate('Группы и каналы');
    await showGroupTab('import');
    await settle(() => document.querySelector('#target-reference')?.value === 'invalid reference');
    const summary = await evaluate(() => document.querySelector('#groups-panel-import [role="status"]').innerText);
    assert.match(summary, /Принято\D*2/);
    assert.match(summary, /Повторы\D*1/);
    await click('.import-errors-open');
    assert.match(await evaluate(() => document.querySelector('.target-import-errors li').innerText), /Строка 3\D+invalid reference/);
    await click('.target-import-errors .dialog-dismiss');
    const invalid = Array.from({ length: targetFailurePageSize + 1 },
      (_, i) => String(i) + 'x'.repeat(TELEGRAM_LIMIT.targetReferenceCodeUnits)).join('\n');
    await fill('#target-reference', invalid);
    await click('#add-target');
    await settle(size => document.querySelectorAll('.target-import-errors li').length === size, targetFailurePageSize);
    await click('.import-errors-open');
    await click('[data-target-failures-page="next"]');
    await settle(() => document.querySelectorAll('.target-import-errors li').length === 1);
    assert.ok(await evaluate(number => document.querySelector('.target-import-errors li').innerText.startsWith('Строка ' + number + ' '),
      targetFailurePageSize + 1));
    await click('.target-import-errors .dialog-dismiss');
    assert.equal(await evaluate(() => document.querySelector('#target-reference').value), invalid);
    await fill('#target-reference', '@corrected_channel');
    await click('#add-target');
    await settle(() => !document.querySelector('#target-reference').value);
    assert.deepEqual(submissions, ['@archive_news', 'invalid reference', 'https://t.me/second_channel', '@corrected_channel']);
    await fill('#target-reference', '@unfinished');
    await click('#show-queue');
    await settle(() => document.querySelector('#groups-tab-queue')?.ariaSelected === 'true' &&
      document.querySelector('[data-target-id="29"]')?.innerText.includes('@corrected_channel'));
    const duplicate = await evaluate(() => document.querySelector('[data-target-id="27"]').innerText);
    assert.match(duplicate, /Уже состоит/);
    assert.match(duplicate, /archive/);
    assert.match(await evaluate(() => document.querySelector('[data-target-id="28"]').innerText), /В очереди/);
    Object.assign(targets[0], { accountName: 'desktop', status: 'awaiting_approval' });
    await settle(() => /одобрения/i.test(document.querySelector('[data-target-id="29"]')?.innerText));
    await checkGroupActions({ click, settle, evaluate, resizeTo }, targets, targetDeletes, targetRetries);
    await resizeTo(360, 600);
    assert.equal(await evaluate(() => {
      const main = document.querySelector('main');
      return main.scrollWidth <= main.clientWidth;
    }), true);
    const fullPage = Array.from({ length: 30 }, (_, i) => '@bulk_channel_' + i);
    const previousSubmissions = submissions.length;
    await showGroupTab('import');
    assert.equal(await evaluate(() => document.querySelector('#target-reference').value), '@unfinished');
    await fill('#target-reference', fullPage.join('\n'));
    await click('#add-target');
    await settle(() => !document.querySelector('#target-reference').value);
    await click('#show-queue');
    await settle(() => document.querySelector('[data-target-id="59"]') && document.querySelector('[data-queue-page="next"]'));
    await click('[data-queue-page="next"]');
    await settle(() => document.querySelector('[data-target-id="56"]')?.innerText.includes('@bulk_channel_26'));
    assert.deepEqual(submissions.slice(previousSubmissions), fullPage);
    const beforeBulk = structuredClone(targets);
    await fill('.queue-filters input', 'BULK_CHANNEL_0');
    await settle(() => document.querySelectorAll('[data-target-id]').length === 1 && !!document.querySelector('[data-target-id="30"]'));
    await evaluate(() => {
      const field = document.querySelector('.queue-filters select');
      field.value = 'failed';
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await settle(() => document.querySelector('#groups-panel-queue')?.innerText.includes('Ничего не найдено'));
    await click('.queue-filters .filter-reset');
    assert.ok(await evaluate(() => document.activeElement.matches('.queue-filters input') && !document.activeElement.value &&
      !document.querySelector('.queue-filters select').value));
    await settle(() => !!document.querySelector('[data-target-id="59"]'));
    const rangeEnd = () => evaluate(() => {
      const boxes = document.querySelectorAll('.target-list input[type="checkbox"]');
      boxes[2].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    });
    await click('[data-target-id="59"] input');
    await rangeEnd();
    await settle(() => document.querySelectorAll('.target-list input:checked').length === 3);
    await rangeEnd();
    await settle(() => !document.querySelector('.target-list input:checked'));
    await click('[data-target-id="59"] input');
    await click('[data-queue-page="next"]');
    await settle(() => !!document.querySelector('[data-target-id="56"]'));
    await click('[data-target-id="56"] input');
    await click('.groups-panel > .target-actions .action-danger');
    await settle(() => document.querySelectorAll('.detail-dialog[open] li').length === 2);
    await click('.detail-dialog[open] .action-danger');
    await settle(() => !document.querySelector('[data-target-id="56"]') && !!document.querySelector('[data-target-id="55"]'));
    assert.deepEqual(targetDeletes.slice(-2).map(row => row.id), ['59', '56']);
    targets.splice(0, targets.length, ...beforeBulk);
    await navigate('Мониторинг');
    await settle(() => document.querySelector('.monitor-row')?.innerText.includes('Есть отставание'));
    await settle(() => document.querySelector('.discussion-lag')?.innerText.includes('2 дн. 0 ч'));
    assert.equal(await evaluate(() => document.querySelectorAll('.monitor-row').length), monitoringPageSize);
    assert.ok(await evaluate(() => {
      const list = document.querySelector('.monitor-results');
      const panel = list.closest('.workspace-panel');
      list.lastElementChild.scrollIntoView({ block: 'nearest' });
      const reachable = list.lastElementChild.getBoundingClientRect().bottom <= innerHeight;
      panel.scrollTop = 0;
      return reachable && list.scrollHeight <= list.clientHeight && panel.scrollWidth <= panel.clientWidth;
    }), 'В узком окне список источников прокручивается вместе с панелью мониторинга.');
    const statuses = await evaluate(() => [...document.querySelectorAll('.monitor-row')].slice(2,4).map(row => row.innerText));
    assert.match(statuses[0], /История сообщений на паузе/);
    assert.match(statuses[0], /Свежие комментарии · 21 с/);
    assert.match(statuses[1], /Сообщения требуют проверки/);
    await evaluate(() => document.querySelectorAll('.monitor-row')[2].querySelector('.source-options').click());
    await settle(() => document.querySelector('.boundary-info')?.innerText.includes('Повторный поиск с'));
    const hold = await evaluate(() => document.querySelector('.monitor-row dialog:modal').innerText);
    assert.match(hold, /Telegram не вернул запись/);
    assert.match(hold, /Источник · P50 0 мс · P95 1,2 с · Замеров 4/);
    assert.match(hold, /Сессия desktop · P50 600 мс · P95 23 с · Замеров 13/);
    assert.doesNotMatch(hold, /Отставание истории обсуждения|Invalid Date|Нет замера/);
    await click('.monitor-row dialog[open] .dialog-dismiss');
    await evaluate(() => document.querySelectorAll('.monitor-row')[1].querySelector('.source-options').click());
    await settle(() => document.querySelector('.monitor-row dialog:modal')?.innerText.includes('Заявка ждёт одобрения'));
    assert.equal(await evaluate(() => !!document.querySelector('.monitor-row dialog:modal :is(select,input,.retry-source)')), false);
    await click('.monitor-row dialog[open] .dialog-dismiss');
    await settle(() => document.querySelectorAll('.activity-trigger').length === 3);
    for (const title of ['Уведомления', 'Журнал действий', 'Резервная копия']) {
      await evaluate(name => [...document.querySelectorAll('.activity-trigger')].find(button => button.innerText.includes(name)).click(), title);
      await settle(name => document.querySelector('.activity dialog:modal h2')?.innerText === name, title);
      if (title === 'Уведомления') {
        await click('.activity dialog:modal .detail-content .action-button');
        assert.ok(await evaluate(() => {
          const dialog = document.querySelector('.activity dialog:modal');
          const save = dialog.querySelector('.dialog-footer .action-primary');
          return save.form === dialog.querySelector('form') && save.getBoundingClientRect().bottom <= innerHeight &&
            dialog.querySelector('.detail-content').scrollWidth <= dialog.querySelector('.detail-content').clientWidth;
        }), 'Настройки уведомлений помещаются по ширине, кнопка сохранения остаётся видимой.');
        await click('.activity dialog:modal .dialog-footer button[type="button"]');
        await settle(() => !document.querySelector('.activity dialog:modal form'));
      }
      await click('.activity dialog[open] .dialog-dismiss');
    }
    await fill('.monitor-tools input', 'desktop');
    await settle(() => document.querySelectorAll('.monitor-row').length === 1);
    assert.equal(await evaluate(() => !!document.querySelector('.monitor-tools [aria-haspopup]')), false);
    await click('.monitor-row .source-options');
    await settle(() => document.querySelector('.monitor-row dialog:modal'));
    assert.doesNotMatch(await evaluate(() => document.querySelector('.monitor-row dialog:modal').innerText), /P50|P95/);
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]'));
    const readLatency = async () => {
      await click('.monitor-toggle');
      await settle(() => document.querySelector('#monitor-details').checkVisibility());
      return evaluate(() => document.querySelector('#monitor-details .latency').innerText);
    };
    const legacy = await readLatency();
    assert.equal(await evaluate(() => !!document.querySelector('.discussion-coverage')), false);
    assert.doesNotMatch(await evaluate(() => document.querySelector('#monitor-details').innerText),
      /цель P95|цель 100%|Свежие комментарии за час|Загрузка CPU сервера|Одновременно на запись/);
    assert.match(legacy, /Просрочено повторов\s+2/);
    assert.doesNotMatch(legacy, /с момента публикации поста|без подтверждённого участия|В архиве после выхода|В архиве недоступных сообщений/);
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]'));
    await fill('.monitor-tools input', '');
    await settle(size => document.querySelectorAll('.monitor-row').length === size, monitoringPageSize);
    const fontSize = await evaluate(() => document.documentElement.dataset.fontSize);
    await resizeTo(360, 600);
    await evaluate(() => {
      document.documentElement.dataset.fontSize = 'extra-large';
      document.querySelector('.monitor-toggle').focus();
    });
    await press('Enter', 13);
    await settle(() => document.activeElement.matches('dialog:modal .dialog-dismiss'));
    await evaluate(() => document.querySelector('.discussion-coverage summary').focus());
    await press('Enter', 13);
    await settle(() => document.querySelector('.discussion-coverage[open]'));
    assert.ok(await evaluate(() => {
      const details = document.querySelector('#monitor-details');
      const content = details.closest('.detail-content');
      const labels = details.querySelectorAll('p, dt, dd, .delivery-goal b, .delivery-goal span');
      return content.scrollWidth <= content.clientWidth && labels.length > 0 &&
        [...labels].every(label => label.scrollWidth <= label.clientWidth);
    }), 'Подсказки и показатели сбора должны помещаться по ширине при крупном тексте.');
    await press('Enter', 13);
    await settle(() => !document.querySelector('.discussion-coverage[open]'));
    await evaluate(() => document.querySelector('.latency-table').focus());
    await press('ArrowRight', 39);
    await settle(() => document.querySelector('.latency-table').scrollLeft > 0);
    await evaluate(() => document.querySelector('dialog:modal .dialog-dismiss').focus());
    await press('Tab', 9);
    await press('End', 35);
    await settle(() => {
      const last = document.querySelector('#monitor-details').lastElementChild;
      return last.getBoundingClientRect().bottom <= last.closest('.detail-content').getBoundingClientRect().bottom + 1;
    });
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]') && document.activeElement.matches('.monitor-toggle'));
    await resizeTo(360, 480);
    await checkGroupAccess({ click, evaluate, settle, press, pressEscape, fill, resizeTo }, access);
    await evaluate(() => document.querySelectorAll('.monitor-row')[5].querySelector('.source-options').focus());
    await press('Enter', 13);
    await settle(() => document.querySelectorAll('.monitor-row dialog:modal li').length === 4);
    const mixed = await evaluate(() => document.querySelector('.monitor-row dialog:modal').innerText);
    assert.match(mixed, /Сообщения · История проверена/);
    assert.match(mixed, /Разных исходных сообщений без подтверждения · 1\. Связанных проверок · 2/);
    assert.match(mixed, /включая текущую · 2/);
    assert.match(mixed, /Разовая проверка возможна с \d/);
    assert.match(mixed, /Очередь · В архиве из-за ограничений Telegram/);
    assert.match(mixed, /Очередь · В архиве · до вступления или начала сбора/);
    assert.match(mixed, /Получение сообщения · Сообщение не подтверждено/);
    assert.doesNotMatch(mixed, /Повтор с|Повторить пропуски|В архиве после выхода|ID исходного сообщения неизвестно/);
    assert.ok(await evaluate(() => {
      const content = document.querySelector('.monitor-row dialog:modal .detail-content');
      return content.scrollWidth <= content.clientWidth && !!content.querySelector('select');
    }), 'Архив отдельных сообщений не скрывает режим сбора в узком окне.');
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]') && document.activeElement.matches('.source-options'));
    await evaluate(() => document.querySelectorAll('.monitor-row')[6].querySelector('.source-options').click());
    await settle(() => document.querySelector('.monitor-row dialog:modal')?.innerText.includes('обновите список «Вступила»'));
    assert.equal(await evaluate(() => !!document.querySelector('.monitor-row dialog:modal :is(select,.retry-source)')), false);
    assert.doesNotMatch(await evaluate(() => document.querySelector('.monitor-row dialog:modal').innerText),
      /Готовы к проверке|На восстановлении|Ближайший срок повтора|Повтор с/);
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]'));
    await evaluate(() => document.querySelector('[aria-label="Сбор и диагностика · -1008"]').focus());
    await press('Enter', 13);
    await settle(() => document.querySelector('.monitor-row dialog:modal li'));
    const protectedSource = await evaluate(() => document.querySelector('.monitor-row dialog:modal').innerText);
    assert.match(protectedSource, /Сохранение запрещено/);
    assert.doesNotMatch(protectedSource, /Повторить пропуски|Повтор с/);
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]'));
    await evaluate(size => { document.documentElement.dataset.fontSize = size; }, fontSize);
    await resizeTo(1100, 740);
    await evaluate(() => document.querySelector('.monitor-toggle').focus());
    const latency = await readLatency();
    await click('.discussion-coverage summary');
    const coverage = await evaluate(() => document.querySelector('.discussion-coverage').innerText);
    assert.match(coverage, /Свыше 5 мин · 6 из 33\s+Риск опоздания · 13/);
    assert.match(coverage, /Свыше 180 с\s+11\s+Свыше 210 с\s+10\s+Свыше 240 с\s+8\s+Свыше 300 с\s+6/);
    assert.match(coverage, /От 10 мин · 4, от 15 мин · 0/);
    assert.match(coverage, /Дольше всего без проверки\s+710 с[\s\S]*Полный обход\s+≈ 345 с\s+Обсуждений за 5 минут\s+≈ 27/);
    assert.match(coverage, /Все отправленные RPC\s+17\s+Запросы проверок\s+14\s+Проверки обсуждений\s+6\s+Проверки свежих\s+5/);
    assert.match(coverage, /долгое ожидание в очереди сессии, сессии может не хватить времени на обход/);
    assert.match(coverage, /Без счётчика у поста\s+15\s+Без уведомлений за час\s+22/);
    assert.match(coverage, /56 с[\s\S]*26 мин 40 с[\s\S]*≈ 3 мин 0 с/);
    assert.match(coverage, /Запросы проверок\s+23\s+Запросов на проверку\s+2,3\s+Попадания в кеш\s+7/);
    assert.match(coverage, /Все отправленные RPC\s+31\s+Ожидали отправки\s+28/);
    assert.match(coverage, /Среднее ожидание\s+655,3 мс\s+Очередь занята\s+85,6%/);
    assert.match(coverage, /Среднее время RPC после отправки\s+68 мс/);
    assert.match(coverage, /Средний интервал проверок\s+240 с\s+Максимальный интервал проверок\s+630 с/);
    assert.match(coverage, /Возможные причины задержки — приостановлена запись в базу/);
    assert.match(latency, /Комментарии · 5 мин\s+6\s+22 с/);
    assert.match(latency, /Комментарии · 1 ч\s+51\s+31 с\s+91 с\s+115 с\s+145 с/);
    assert.match(latency, /Комментарии · 24 ч\s+410\s+56 с/);
    assert.match(latency, /Свыше 5 мин\s+8\s+Свыше 15 мин\s+3\s+Свыше 30 мин\s+0/);
    assert.match(latency, /Изменение просрочки за 5 мин, проверок\s+-7/);
    assert.match(latency, /До устранения просрочки\s+≈ 1 ч 24 мин/);
    const collection = await evaluate(() => document.querySelector('#monitor-details').innerText);
    assert.match(collection, /цель 100% за 30 минут\s+98% · 49 из 50/);
    assert.match(collection, /Активных веток\s+12\s+Максимум\s+1[\s\u00a0]?800,001 с/);
    assert.match(collection, /Свыше 30 мин · 1\s+Пауза сессии\s+0\s+Без проверки обсуждения\s+0\s+Причина неизвестна\s+1/);
    assert.match(collection, /Комментарии за час · цель P95 ≤ 5 мин/);
    assert.match(collection, /94,4% · 51 из 54 · Ниже цели/);
    assert.match(collection, /Свежие комментарии за час\s+За 5 минут\s+50 из 51\s+P95\s+113 с\s+P99\s+300,001 с\s+Максимум\s+300,001 с/);
    assert.match(collection, /Загрузка CPU сервера\s+53%/);
    assert.match(collection, /Одновременно на запись\s+4/);
    assert.match(collection, /50–60%\. Лимит параллельной записи/);
    assert.match(collection, /Использовано лимита RPC за час\s+96%/);
    assert.match(collection, /Повторные страницы\s+2 · 10%/);
    assert.match(latency, /Ожидают пересмотра среди активных\s+325/);
    assert.match(latency, /в течение 7 суток с момента публикации поста/);
    assert.match(latency, /Просрочено повторов\s+113/);
    assert.match(latency, /Из них без подтверждённого участия\s+106/);
    assert.match(latency, /гостевое чтение/);
    assert.match(latency, /Активные проверки\s+540/);
    assert.match(latency, /Ожидают одобрения заявки\s+35/);
    assert.match(latency, /Без доступа к чату\s+6/);
    assert.match(latency, /В архиве после выхода\s+65/);
    assert.match(latency, /В архиве недоступных сообщений\s+17/);
    assert.match(latency, /Ждут разовой проверки\s+18/);
    assert.match(latency, /В архиве из-за ограничений Telegram\s+4/);
    assert.match(latency, /Архив · до вступления или начала сбора\s+2/);
    assert.match(latency, /Разных исходных сообщений без подтверждения · 8\. Связанных проверок · 27/);
    assert.match(latency, /Без доступа из-за неподтверждённого участия · 3/);
    assert.match(latency, /На паузе\s+0/);
    assert.match(await evaluate(() => document.querySelector('dl[aria-label="Запросы по задачам"]').innerText), /Восстановление истории\s+9/);
    await settle(() => document.querySelector('.monitor')?.innerText.includes('Запись в базу отстаёт'));
    assert.match(await evaluate(() => document.querySelector('dl[aria-label="Запись сообщений"]').innerText), /1,5 МиБ[\s\S]*57 мс/);
    assert.match(await evaluate(() => document.querySelector('dl[aria-label="Запись повторов"]').innerText), /129/);
    assert.equal(await evaluate(() => {
      const main = document.querySelector('main');
      return main.scrollWidth <= main.clientWidth;
    }), true);
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]') && document.activeElement.matches('.monitor-toggle'));
    await click('[data-monitor-page="next"]');
    await settle(() => document.querySelectorAll('.monitor-row').length === 1);
    assert.equal(await evaluate(() => document.querySelector('.monitor').innerText.includes('Запись в базу отстаёт')), false);
    const empty = await readLatency();
    assert.equal(await evaluate(() => !!document.querySelector('.discussion-coverage')), false);
    assert.equal(await evaluate(() => !!document.querySelector('.delivery-goal')), false);
    assert.doesNotMatch(empty, /Комментарии · 5 мин|Комментарии · 24 ч|Каналы с задержкой|Изменение просрочки|До устранения просрочки/);
    assert.match(empty, /Из них без подтверждённого участия\s+0/);
    assert.match(empty, /В архиве после выхода\s+71/);
    assert.match(empty, /В архиве недоступных сообщений\s+0/);
    assert.doesNotMatch(empty, /гостевое чтение|Ждут разовой проверки|Разных исходных сообщений/);
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]'));
    await click('.monitor-row .source-options');
    await settle(() => document.querySelector('.monitor-row dialog:modal li'));
    const visitor = await evaluate(() => document.querySelector('.monitor-row dialog:modal').innerText);
    assert.match(visitor, /Ближайший срок повтора/);
    assert.equal(await evaluate(() => !!document.querySelector('.monitor-row :is(select,input,.check-source,.retry-source)')), false);
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]'));
    await click('[data-monitor-page="previous"]');
    await settle(size => document.querySelectorAll('.monitor-row').length === size, monitoringPageSize);
    await evaluate(() => document.querySelectorAll('.monitor-row')[4].querySelector('.source-options').click());
    await settle(() => document.querySelector('.monitor-row dialog li')?.innerText.includes('Очередь · В архиве после выхода'));
    assert.equal(await evaluate(() => !!document.querySelector('.monitor-row dialog :is(select,.retry-source)')), false);
    assert.doesNotMatch(await evaluate(() => document.querySelectorAll('.monitor-row')[4].innerText), /Повтор с/);
    pressEscape();
    await settle(() => !document.querySelector('dialog[open]'));
    await click('.source-options');
    await settle(() => document.querySelector('.monitor-row dialog')?.matches(':modal'));
    await settle(() => document.querySelector('.monitor-row dialog')?.innerText.includes('Страниц истории с подключения · 17'));
    await settle(() => document.querySelector('.reply-reasons dt')?.innerText === 'Временный сбой' && document.querySelector('.reply-reasons dd')?.innerText === '1');
    await settle(() => document.querySelector('.monitor-row dialog code')?.innerText === 'CHANNEL_PRIVATE');
    const details = await evaluate(() => document.querySelector('.monitor-row dialog li').innerText);
    assert.match(details, /Ограничен доступ/);
    assert.match(details, /ID исходного сообщения 40/);
    assert.match(details, /Начало ветки ID 30/);
    await click('.monitor-row dialog section footer button:last-child');
    await settle(() => document.querySelector('.monitor-row dialog li b')?.innerText === 'Сообщение 62');
    assert.match(await evaluate(() => document.querySelector('.monitor-row dialog li').innerText), /Очередь · Активная проверка/);
    await click('.retry-source');
    await settle(() => document.querySelector('.monitor-row')?.innerText.includes('На восстановлении · 13'));
    await settle(() => document.querySelector('.monitor-row dialog li b')?.innerText === 'Сообщение 61' &&
      document.querySelector('.monitor-row dialog li')?.innerText.includes('Очередь · Активная проверка'));
    assert.equal(await evaluate(() => !!document.querySelector('.retry-source')), false);
    await click('.monitor-row .dialog-dismiss');
    await settle(() => !document.querySelector('.monitor-row button').disabled);
    await click('.monitor-row button');
    await settle(() => document.querySelector('.monitor')?.innerText.includes('Проверка запрошена'));
    await click('.source-options');
    await settle(() => !document.querySelector('.monitor-row select').disabled);
    await evaluate(() => {
      const select = document.querySelector('.monitor-row select');
      select.value = 'comments';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await settle(() => document.querySelector('.monitor-row select')?.value === 'comments');
    assert.equal(sourceMode, 'comments');
    await click('.monitor-row .dialog-dismiss');
    await evaluate(() => document.querySelectorAll('.monitor-row')[1].querySelector('.source-options').click());
    await settle(() => !!document.querySelector('.monitor-row dialog:modal select'));
    await click('.monitor-row dialog[open] .dialog-dismiss');
    await navigate('Сессии Telegram');
    await settle(() => document.querySelector('[data-session-participation="desktop"]')?.checked === false);
    await click('[data-session-participation="desktop"]');
    await settle(() => document.querySelector('[data-session-participation="desktop"]')?.checked === true);
    assert.equal(sessions[0].acceptsJoins, true);
    await resizeTo(360, 600);
    await checkSessionTargets({ click, settle, evaluate, resizeTo, press, pressEscape }, targets, detailRequests);
    await checkSessionCleanup({ click, settle, evaluate }, cleanup);
    await checkSessionDelete({ click, settle, evaluate, pressEscape, navigate }, deletions);
    await evaluate(() => {
      const row = document.querySelector('[data-session-targets-toggle="archive"]').closest('li');
      const connect = [...row.querySelectorAll('button')].find(button => button.textContent.trim() === 'Подключить');
      connect.click();
    });
    await settle(() => !!document.querySelector('[data-session-participation="archive"]'));
    const originalCount = sessions.length;
    sessions.push(...Array.from({ length: sessionListPageSize + 1 }, (_, i) => ({ accountName: 'paged-' + i })));
    await click('.session-toolbar button:not(#new-session)');
    await settle(size => document.querySelectorAll('[data-session-row]').length === size, sessionListPageSize);
    await resizeTo(360, 600);
    await settle();
    assert.ok(await evaluate(() => {
      const list = document.querySelector('.session-list');
      const filters = document.querySelector('.session-filters');
      const top = filters.getBoundingClientRect().top;
      list.scrollTop = list.scrollHeight;
      return list.scrollTop > 0 && list.scrollWidth <= list.clientWidth &&
        filters.getBoundingClientRect().top === top && list.lastElementChild.getBoundingClientRect().bottom <= innerHeight;
    }), 'При прокрутке сессий поиск остаётся на месте, последняя строка доступна.');
    assert.ok(await evaluate(() => {
      const actions = document.querySelectorAll('.session-list [data-session-errors-open]');
      const key = name => document.activeElement.dispatchEvent(new KeyboardEvent('keydown',
        { key: name, bubbles: true, cancelable: true }));
      actions[0].focus();
      key('ArrowDown');
      if (document.activeElement !== actions[1]) return false;
      key('End');
      if (document.activeElement !== actions[actions.length - 1]) return false;
      key('ArrowUp');
      if (document.activeElement !== actions[actions.length - 2]) return false;
      key('Home');
      return document.activeElement === actions[0] && !document.querySelector('dialog:modal');
    }), 'Стрелки, Home и End сохраняют тип действия при навигации между сессиями.');
    await fill('[data-session-search]', 'paged-');
    await click('[data-sessions-page="next"]');
    await settle(() => document.activeElement.matches('.session-list') &&
      document.querySelectorAll('[data-session-row]').length === 1);
    assert.equal(await evaluate(() => document.querySelector('[data-session-search]').value), 'paged-');
    await click('[data-sessions-page="previous"]');
    await settle(size => document.activeElement.matches('.session-list') &&
      document.querySelectorAll('[data-session-row]').length === size, sessionListPageSize);
    sessions.length = originalCount;
    await navigate('Настройки');
    await click('#settings-tab-server');
    await settle(() => document.querySelector('[data-server-status]')?.dataset.serverStatus === 'connected');
    await click('[data-server-action="connect"]');
    await settle(() => document.querySelector('[data-server-status]')?.dataset.serverStatus === 'connected' &&
      document.querySelector('#server-connected')?.checkVisibility());
    await disconnect();
    await navigate('Группы и каналы');
    await settle(() => document.querySelector('#open-connection')?.checkVisibility());
    assert.equal(await evaluate(() => !!document.querySelector('#target-reference, [data-target-id], #server-ip')), false);
    await click('#open-connection');
    await waitForPage('Настройки');
    await enterServerAddress();
    devices.approve();
    await waitForPage('Группы и каналы');
    await settle(() => document.querySelector('#groups-tab-queue')?.ariaSelected === 'true' &&
      document.querySelector('[data-target-id="59"]')?.checkVisibility());

    // Leaving the pending connection setup cancels its return-to-login navigation.
    await navigate('Настройки');
    await click('#settings-tab-server');
    await settle(() => document.querySelector('[data-server-status]')?.dataset.serverStatus === 'connected');
    await disconnect();
    await navigate('Сессии Telegram');
    await click('#new-session');
    await waitForPage('Настройки');
    await enterServerAddress();
    const responseHeld = once(sessionList, 'hold-next-response', { signal: AbortSignal.timeout(12000) });
    devices.approve();
    const [release] = await responseHeld;
    try {
      await navigate('Группы и каналы');
      await settle(() => !!document.querySelector('#groups-heading') && !document.querySelector('#groups-tab-queue, [data-target-id]'));
    } finally {
      release();
    }
    await settle(() => document.querySelector('#app-sidebar [aria-current="page"]')?.ariaLabel === 'Группы и каналы' &&
      document.querySelector('[data-target-id="59"]')?.checkVisibility() && !document.querySelector('#open-connection'));
  } finally {
    server.forceShutdown();
    health.closeAllConnections();
    await new Promise(resolve => health.close(resolve));
  }
}
