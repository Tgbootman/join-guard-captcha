// Offline tests: real SQLite (node:sqlite) behind a D1-shaped adapter,
// mocked Telegram API via global fetch. No real tokens anywhere.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, { dispatchUpdate, runTimeoutTick, makeQuestion } from '../src/index.js';

class SqliteD1 {
  constructor() {
    this.db = new DatabaseSync(':memory:');
  }

  prepare(sql) {
    const db = this.db;
    let args = [];
    const stmt = {
      bind(...a) { args = a; return stmt; },
      async run() {
        const info = db.prepare(sql).run(...args);
        return { success: true, meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
      },
      async all() {
        return { results: db.prepare(sql).all(...args) };
      },
      async first() {
        return db.prepare(sql).get(...args) || null;
      },
    };
    return stmt;
  }
}

const NOW = Date.UTC(2026, 0, 1, 12, 0, 0);
const GROUP = { id: -100123, type: 'supergroup', title: 'Test Group' };
const ADMIN = { id: 1, first_name: 'Admin' };
const NEWBIE = { id: 42, first_name: 'New', username: 'newbie' };

let calls;
let env;
let messageSeq;

function fakeFetch(url, opts) {
  const body = opts && opts.body ? JSON.parse(opts.body) : {};
  const method = url.split('/').pop();
  calls.push({ method, body });
  const reply = (result) => Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, result }) });
  if (method === 'getMe') return reply({ id: 999, username: 'testguardbot' });
  if (method === 'getChatMember') {
    if (body.user_id === 999) {
      return reply({ status: 'administrator', can_restrict_members: true, can_delete_messages: true, can_invite_users: true });
    }
    return reply({ status: body.user_id === ADMIN.id ? 'administrator' : 'member' });
  }
  if (method === 'getChatAdministrators') return reply([{ status: 'creator', user: ADMIN }]);
  if (method === 'sendMessage') {
    messageSeq += 1;
    return reply({ message_id: messageSeq, chat: { id: body.chat_id } });
  }
  return reply(true);
}

beforeEach(() => {
  calls = [];
  messageSeq = 100;
  globalThis.fetch = fakeFetch;
  env = {
    DB: new SqliteD1(),
    BOT_TOKEN: '999:test-token-placeholder',
    WEBHOOK_SECRET: 'test-secret-placeholder',
    BOT_USERNAME: 'testguardbot',
  };
});

let updateSeq = 0;
function upd(partial) {
  updateSeq += 1;
  return { update_id: updateSeq, ...partial };
}

async function botAdded() {
  await dispatchUpdate(env, upd({
    my_chat_member: {
      chat: GROUP,
      new_chat_member: {
        status: 'administrator', user: { id: 999, is_bot: true },
        can_restrict_members: true, can_delete_messages: true, can_invite_users: true,
      },
    },
  }), NOW);
}

async function memberJoins(user = NEWBIE, now = NOW) {
  await dispatchUpdate(env, upd({
    chat_member: {
      chat: GROUP,
      old_chat_member: { status: 'left', user },
      new_chat_member: { status: 'member', user },
    },
  }), now);
}

function lastChallengeButtons() {
  const sent = calls.filter((c) => c.method === 'sendMessage' && c.body.reply_markup);
  return sent[sent.length - 1];
}

async function answerWith(user, pickCorrect) {
  const sent = lastChallengeButtons();
  const buttons = sent.body.reply_markup.inline_keyboard.flat();
  // The correct option is the one stored in the DB challenge row.
  const row = env.DB.db.prepare("SELECT * FROM challenges WHERE status = 'pending' ORDER BY id DESC").get();
  const options = JSON.parse(row.options_json);
  const idx = pickCorrect
    ? options.indexOf(row.answer)
    : options.findIndex((o) => o !== row.answer);
  assert.equal(buttons[idx].text, options[idx]);
  await dispatchUpdate(env, upd({
    callback_query: {
      id: 'cb1', from: user, data: `ans:${row.id}:${idx}`,
      message: { message_id: 101, chat: GROUP },
    },
  }), NOW + 1000);
  return row;
}

test('math question has 4 unique options including the answer', () => {
  const q = makeQuestion('math', {}, 'zh', () => 0.42);
  assert.equal(q.options.length, 4);
  assert.equal(new Set(q.options).size, 4);
  assert.ok(q.options.includes(q.answer));
});

test('open group: new member muted, correct answer unmutes and records pass', async () => {
  await botAdded();
  await memberJoins();
  const mute = calls.find((c) => c.method === 'restrictChatMember' && c.body.permissions.can_send_messages === false);
  assert.ok(mute, 'new member should be muted');
  await answerWith(NEWBIE, true);
  const unmute = calls.filter((c) => c.method === 'restrictChatMember').pop();
  assert.equal(unmute.body.permissions.can_send_messages, true);
  const record = env.DB.db.prepare('SELECT * FROM records').get();
  assert.equal(record.result, 'passed');
});

test('open group: wrong answer bans for a day and records failure', async () => {
  await botAdded();
  await memberJoins();
  await answerWith(NEWBIE, false);
  const ban = calls.find((c) => c.method === 'banChatMember');
  assert.ok(ban);
  assert.ok(ban.body.until_date > NOW / 1000);
  assert.equal(env.DB.db.prepare('SELECT * FROM records').get().result, 'failed');
});

test('another user cannot answer someone else\'s question', async () => {
  await botAdded();
  await memberJoins();
  await answerWith({ id: 77, first_name: 'Other' }, true);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM challenges WHERE status = 'pending'").get().n, 1);
  assert.ok(!calls.some((c) => c.method === 'banChatMember'));
});

test('join request: question in DM, correct answer approves', async () => {
  await botAdded();
  await dispatchUpdate(env, upd({
    chat_join_request: { chat: GROUP, from: NEWBIE },
  }), NOW);
  const dm = lastChallengeButtons();
  assert.equal(dm.body.chat_id, NEWBIE.id);
  await answerWith(NEWBIE, true);
  assert.ok(calls.some((c) => c.method === 'approveChatJoinRequest'));
  assert.equal(env.DB.db.prepare('SELECT * FROM records').get().result, 'passed');
});

test('join request: wrong answer declines', async () => {
  await botAdded();
  await dispatchUpdate(env, upd({ chat_join_request: { chat: GROUP, from: NEWBIE } }), NOW);
  await answerWith(NEWBIE, false);
  assert.ok(calls.some((c) => c.method === 'declineChatJoinRequest'));
});

test('timeout tick bans open-group user and marks timeout', async () => {
  await botAdded();
  await memberJoins();
  const expired = await runTimeoutTick(env, NOW + 301 * 1000);
  assert.equal(expired, 1);
  assert.ok(calls.some((c) => c.method === 'banChatMember'));
  assert.equal(env.DB.db.prepare('SELECT * FROM records').get().result, 'timeout');
});

test('strict mode: two questions then 24h probation restriction', async () => {
  await botAdded();
  env.DB.db.prepare('UPDATE group_configs SET strict = 1').run();
  await memberJoins();
  await answerWith(NEWBIE, true); // step 1
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM challenges WHERE status = 'pending'").get().n, 1);
  await answerWith(NEWBIE, true); // step 2
  const last = calls.filter((c) => c.method === 'restrictChatMember').pop();
  assert.equal(last.body.permissions.can_send_messages, true);
  assert.equal(last.body.permissions.can_send_photos, false);
  assert.ok(last.body.until_date >= NOW / 1000 + 86000);
  assert.equal(env.DB.db.prepare('SELECT * FROM records').get().result, 'passed');
});

test('custom question via panel state flow, then used for verification', async () => {
  await botAdded();
  const dm = (text) => dispatchUpdate(env, upd({
    message: { chat: { id: ADMIN.id, type: 'private' }, from: ADMIN, text },
  }), NOW);
  await dispatchUpdate(env, upd({
    callback_query: { id: 'c1', from: ADMIN, data: `custom:${GROUP.id}`, message: { message_id: 5, chat: { id: ADMIN.id } } },
  }), NOW);
  await dm('本群暗号是什么？');
  await dm('芝麻开门');
  await dm('苹果,香蕉,葡萄');
  const cfg = env.DB.db.prepare('SELECT * FROM group_configs').get();
  assert.equal(cfg.question_type, 'custom');
  assert.equal(cfg.custom_answer, '芝麻开门');
  await memberJoins();
  const sent = lastChallengeButtons();
  assert.ok(sent.body.text.includes('本群暗号是什么？'));
  await answerWith(NEWBIE, true);
  assert.equal(env.DB.db.prepare('SELECT * FROM records').get().result, 'passed');
});

test('panel: non-admin is denied group panel', async () => {
  await botAdded();
  await dispatchUpdate(env, upd({
    callback_query: {
      id: 'c2', from: { id: 55, first_name: 'Stranger' }, data: `g:${GROUP.id}`,
      message: { message_id: 6, chat: { id: 55 } },
    },
  }), NOW);
  const ack = calls.find((c) => c.method === 'answerCallbackQuery');
  assert.equal(ack.body.show_alert, true);
  assert.ok(!calls.some((c) => c.method === 'editMessageText' && String(c.body.text).includes('Test Group')));
});

test('panel: admin toggles verification off, stats and clear work', async () => {
  await botAdded();
  await memberJoins();
  await answerWith(NEWBIE, false);
  const tap = (data) => dispatchUpdate(env, upd({
    callback_query: { id: 'c3', from: ADMIN, data, message: { message_id: 7, chat: { id: ADMIN.id } } },
  }), NOW + 2000);
  await tap(`stats:${GROUP.id}`);
  assert.ok(calls.some((c) => c.method === 'editMessageText' && String(c.body.text).includes('未通过：1')));
  await tap(`clearok:${GROUP.id}`);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM records').get().n, 0);
  await tap(`tgl:${GROUP.id}`);
  assert.equal(env.DB.db.prepare('SELECT enabled FROM group_configs').get().enabled, 0);
});

test('disabled verification lets new members in without a question', async () => {
  await botAdded();
  env.DB.db.prepare('UPDATE group_configs SET enabled = 0').run();
  await memberJoins();
  assert.ok(!calls.some((c) => c.method === 'restrictChatMember'));
});

test('webhook rejects wrong secret and dedupes updates', async () => {
  const bad = await worker.fetch(new Request('https://example.workers.dev/webhook', {
    method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'wrong' },
    body: JSON.stringify({ update_id: 1 }),
  }), env);
  assert.equal(bad.status, 401);
  const health = await worker.fetch(new Request('https://example.workers.dev/health'), env);
  assert.equal(health.status, 200);

  await botAdded();
  const join = upd({
    chat_member: {
      chat: GROUP,
      old_chat_member: { status: 'left', user: NEWBIE },
      new_chat_member: { status: 'member', user: NEWBIE },
    },
  });
  await dispatchUpdate(env, join, NOW);
  await dispatchUpdate(env, join, NOW); // duplicate delivery
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM challenges').get().n, 1);
});
