import { storageSchema } from "./storage-schema";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const id = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const [admin, alice, bob] = [id(1), id(2), id(3)];
const [event, slot, draft] = [id(11), id(12), id(13)];

async function setup(t: { after: (fn: () => unknown) => void }) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated;
    ${storageSchema}
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated;
    insert into auth.users values ('${admin}'),('${alice}'),('${bob}');`);
  for (const file of readdirSync("supabase/migrations")
    .filter((n) => n.endsWith(".sql"))
    .sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`insert into events(id,title,topic,type,venue,city,author,source,origin,visible) values
      ('${event}','Lab','AI','Workshop','JKU','Linz','Mira','https://example.org/1','community',true),
      ('${draft}','Draft','AI','Workshop','JKU','Linz','Mira','https://example.org/2','community',false);
    insert into occurrences(id,event_id,"start") values ('${slot}','${event}',now()+interval '1 day');
    insert into profiles(user_id,alias) values ('${admin}','Root'),('${alice}','Alice'),('${bob}','Bob');
    insert into comments(user_id,event_id,body) values ('${bob}','${event}','Buy followers');
    -- This is the documented way to grant the first admin role.
    insert into iventz_private.admins(user_id) values ('${admin}');`);
  const rows = async (sql: string) =>
    (await db.query<Record<string, unknown>>(sql)).rows;
  const one = async <T>(sql: string) =>
    Object.values((await rows(sql))[0])[0] as T;
  const as = (user: string | null) =>
    db.exec(
      user
        ? `reset role; set role authenticated; set test.uid='${user}'`
        : `reset role; set role anon; set test.uid=''`,
    );
  const comment = await one<string>("select id from comments");
  return { db, rows, one, as, comment };
}
type Item = {
  id: string;
  status: string;
  reason: string;
  reporter: string;
  event: { title: string; visible: boolean };
  comment: { body: string; author: string; hidden: boolean } | null;
};

test("members report content and only a database admin can read the queue", async (t) => {
  const { db, rows, one, as, comment } = await setup(t);
  const report = (target = "") =>
    one<string>(
      `select report_content('${event}','spam','Looks like an ad'${target})`,
    );

  await as(null);
  await assert.rejects(report(), /permission denied/);
  await assert.rejects(rows("select is_admin()"), /permission denied/);
  await assert.rejects(rows("select moderation_queue()"), /permission denied/);

  await as(alice);
  const post = await report();
  assert.equal(await report(), post, "an open report is not duplicated");
  const reply = await report(`,'${comment}'`);
  assert.notEqual(reply, post);
  await assert.rejects(report(`,'${id(99)}'`), /not_found/);
  await assert.rejects(
    one(`select report_content('${draft}','spam')`),
    /not_found/,
  );
  await assert.rejects(
    one(`select report_content('${event}','rude')`),
    /invalid/,
  );
  await assert.rejects(
    one(`select report_content('${event}','other','${"x".repeat(1001)}')`),
    /invalid/,
  );

  // The role is checked in the database on every call.
  assert.equal(await one("select is_admin()"), false);
  await assert.rejects(
    rows("select moderation_queue()"),
    /insufficient_privilege/,
  );
  await assert.rejects(
    rows("select moderation_history()"),
    /insufficient_privilege/,
  );
  await assert.rejects(
    rows(`select moderate('${post}','hide')`),
    /insufficient_privilege/,
  );
  await assert.rejects(
    db.exec(`insert into iventz_private.admins(user_id) values ('${alice}')`),
    /permission denied/,
  );
  await assert.rejects(
    rows("select * from iventz_private.moderation_log"),
    /permission denied/,
  );
  await assert.rejects(
    db.exec(`insert into reports(event_id,reason) values ('${event}','spam')`),
    /permission denied/,
  );
  await assert.rejects(
    db.exec(`update reports set status='dismissed'`),
    /permission denied/,
  );
  await assert.rejects(db.exec(`delete from reports`), /permission denied/);
  await assert.rejects(
    db.exec(`update comments set hidden=true`),
    /permission denied/,
  );
  await assert.rejects(
    rows("select resolved_by from reports"),
    /permission denied/,
  );

  // A member reads back their own reports only.
  const columns =
    "id,user_id,event_id,comment_id,reason,details,created,status";
  assert.equal((await rows(`select ${columns} from reports`)).length, 2);
  await as(bob);
  assert.deepEqual(await rows(`select ${columns} from reports`), []);
  await report();

  await as(admin);
  assert.equal(await one("select is_admin()"), true);
  const queue = await one<Item[]>("select moderation_queue()");
  assert.deepEqual(
    queue.map((r) => [
      r.id,
      r.status,
      r.reporter,
      r.comment?.body ?? r.event.title,
    ]),
    [
      [post, "open", "Alice", "Lab"],
      [reply, "open", "Alice", "Buy followers"],
      [queue[2].id, "open", "Bob", "Lab"],
    ],
  );
  assert.equal(queue[1].comment?.author, "Bob");
  assert.ok(
    !JSON.stringify(queue).includes(alice),
    "no account ids leave the function",
  );
  assert.deepEqual(await one("select moderation_queue(true)"), []);
});

test("hide, restore and dismiss change public content and leave an audit trail", async (t) => {
  const { db, rows, one, as, comment } = await setup(t);
  const visible = async () => {
    const [row] = await rows(
      `select comments from activity(array['${event}'::uuid])`,
    );
    return row ? (row.comments as { body: string }[]).map((c) => c.body) : null;
  };
  await as(alice);
  const post = await one<string>(
    `select report_content('${event}','incorrect')`,
  );
  const reply = await one<string>(
    `select report_content('${event}','spam','','${comment}')`,
  );
  await as(bob);
  const second = await one<string>(
    `select report_content('${event}','offensive')`,
  );
  const status = async () => {
    await db.exec("reset role");
    const list = await rows("select id,status from reports");
    await as(admin);
    return Object.fromEntries(list.map((r) => [r.id, r.status]));
  };

  await as(admin);
  await assert.rejects(
    rows(`select moderate('${id(98)}','hide')`),
    /not_found/,
  );
  await assert.rejects(rows(`select moderate('${post}','delete')`), /invalid/);
  await assert.rejects(
    rows(`select moderate('${post}','restore')`),
    /conflict/,
  );

  // Hiding a comment keeps the post public.
  assert.deepEqual(
    await one(`select moderate('${reply}','hide','Advertising')`),
    {
      id: reply,
      status: "actioned",
    },
  );
  assert.deepEqual(await visible(), []);
  await assert.rejects(rows(`select moderate('${reply}','hide')`), /conflict/);
  await as(bob);
  await assert.rejects(
    one(`select report_content('${event}','spam','','${comment}')`),
    /not_found/,
    "a hidden comment cannot be reported again",
  );
  assert.equal(
    await one("select hidden from comments"),
    true,
    "the author can see the decision",
  );
  await as(admin);
  await one(`select moderate('${reply}','restore')`);
  assert.deepEqual(await visible(), ["Buy followers"]);
  await assert.rejects(
    rows(`select moderate('${reply}','restore')`),
    /conflict/,
  );

  // Hiding a post closes every open report on it and removes it from public reads.
  await one(`select moderate('${post}','hide')`);
  assert.deepEqual(await status(), {
    [post]: "actioned",
    [second]: "actioned",
    [reply]: "restored",
  });
  await as(null);
  assert.deepEqual(await rows("select id from events"), []);
  assert.deepEqual(await rows("select id from occurrences"), []);
  assert.equal(await visible(), null);
  await as(admin);
  const resolved = await one<Item[]>("select moderation_queue(true)");
  assert.equal(resolved.length, 3);
  assert.equal(resolved.find((r) => r.id === post)?.event.visible, false);
  assert.equal(
    (resolved[0] as Item & { resolved_by: string }).resolved_by,
    "Root",
  );
  await one(
    `select moderate('${second}','restore','Checked with the organizer')`,
  );
  assert.deepEqual(await status(), {
    [post]: "restored",
    [second]: "restored",
    [reply]: "restored",
  });
  await as(null);
  assert.equal((await rows("select id from events")).length, 1);

  // Dismissing touches one report and no content.
  await as(alice);
  const again = await one<string>(`select report_content('${event}','other')`);
  await as(admin);
  await one(`select moderate('${again}','dismiss')`);
  await assert.rejects(
    rows(`select moderate('${again}','dismiss')`),
    /conflict/,
  );
  await assert.rejects(
    rows(`select moderate('${again}','restore')`),
    /conflict/,
  );
  assert.deepEqual(await one("select moderation_queue()"), []);

  const history = await one<Record<string, unknown>[]>(
    "select moderation_history()",
  );
  assert.deepEqual(
    history.map((h) => [h.action, h.target, h.actor, h.note, h.title]),
    [
      ["dismiss", "post", "Root", "", "Lab"],
      ["restore", "post", "Root", "Checked with the organizer", "Lab"],
      ["hide", "post", "Root", "", "Lab"],
      ["restore", "comment", "Root", "", "Lab"],
      ["hide", "comment", "Root", "Advertising", "Lab"],
    ],
  );

  // A never published event cannot be made public through the queue.
  await db.exec(`reset role; insert into reports(user_id,event_id,reason,status,resolved_at)
    values ('${alice}','${draft}','spam','dismissed',now())`);
  const stray = await one<string>(
    `select id from reports where event_id='${draft}'`,
  );
  await as(admin);
  await assert.rejects(
    rows(`select moderate('${stray}','restore')`),
    /conflict/,
  );

  // The trail outlives the content, the reports and the moderator's account.
  await db.exec(`reset role; delete from events where id='${event}';
    delete from auth.users where id='${admin}'`);
  assert.equal(
    await one("select count(*)::int from reports where event_id is not null"),
    1,
  );
  assert.equal(
    await one("select count(*)::int from iventz_private.moderation_log"),
    5,
  );
  assert.equal(await one("select count(*)::int from iventz_private.admins"), 0);
});

test("reports are rate limited per member", async (t) => {
  const { db, one, as } = await setup(t);
  await db.exec(`insert into events(id,title,topic,type,venue,city,author,source,origin,visible)
    select ('00000000-0000-4000-8000-0000000001'||lpad(n::text,2,'0'))::uuid,'E'||n,'AI','Talk','JKU','Linz','Mira',
      'https://example.org/e'||n,'community',true from generate_series(1,11) n`);
  await as(alice);
  for (let n = 1; n <= 10; n++)
    await one(`select report_content('${id(100 + n)}','spam')`);
  await assert.rejects(
    one(`select report_content('${id(111)}','spam')`),
    /rate_limit/,
  );
  await as(bob);
  await one(`select report_content('${id(111)}','spam')`);
});

test("hidden content stays restorable after the reporter leaves and after newer decisions", async (t) => {
  const { db, one, as } = await setup(t);
  await db.exec(`insert into events(id,title,topic,type,venue,city,author,source,origin,visible)
    values('${id(201)}','Later','AI','Talk','JKU','Linz','Mira','https://example.org/later','community',true)`);
  await as(alice);
  const hidden = await one<string>(`select report_content('${event}','spam')`);
  const later = await one<string>(`select report_content('${id(201)}','spam')`);
  await as(admin);
  await one(`select moderate('${hidden}','hide')`);
  await one(`select moderate('${later}','dismiss')`);
  await db.exec(`reset role; delete from auth.users where id='${alice}'`);
  await as(admin);
  const queue = await one<Item[]>(`select moderation_queue(true,1)`);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].id, hidden);
  assert.equal(queue[0].reporter, "Community member");
  await one(`select moderate('${hidden}','restore')`);
  assert.equal(
    await one(`select visible from events where id='${event}'`),
    true,
  );
});

test("post changes are versioned, private until accepted and notify saved plans only", async (t) => {
  const { db, one, as, rows } = await setup(t);
  await db.exec(`update events set author_key=(select public_id from profiles where user_id='${alice}') where id='${event}';
    insert into reactions values ('${bob}','${slot}','save'),('${bob}','${slot}','going'),('${admin}','${slot}','like')`);
  const mutate = (action: string, patch = {}, revision = 0, edit?: string) =>
    one(
      `select change_event('${slot}',${revision},'${action}','${JSON.stringify(patch)}','Organizer confirmed it',${edit ? "'" + edit + "'" : "null"})`,
    );
  const inbox = (read?: string) =>
    one<{
      pending: { id: string; original: { city: string } }[];
      notices: { id: string; kind: string; seen: boolean }[];
    }>(`select event_inbox(${read ? "array['" + read + "'::uuid]" : ""})`);
  await as(null);
  await assert.rejects(mutate("edit", { city: "Paris" }), /permission denied/);
  await assert.rejects(inbox(), /permission denied/);
  await as(bob);
  await assert.rejects(mutate("edit", { city: "Paris" }), /not_allowed/);
  await assert.rejects(mutate("suggest", { note: "oops" }), /invalid_change/);
  await assert.rejects(
    mutate("suggest", { author_key: admin }),
    /invalid_change/,
  );
  await assert.rejects(mutate("suggest", { start: "bad" }), /invalid_change/);
  await assert.rejects(
    mutate("suggest", { due: "2040-01-01T00:00:00Z" }),
    /invalid_change/,
  );
  await assert.rejects(mutate("suggest", { city: "Linz" }), /no_change/);
  await mutate("suggest", { city: "Vienna" });
  await assert.rejects(mutate("suggest", { city: "Paris" }), /already_pending/);
  await assert.rejects(one("select pending_edits(true)"), /not_allowed/);
  assert.equal((await inbox()).pending.length, 0);
  await as(alice);
  assert.equal(await one("select city from events"), "Linz");
  assert.equal((await rows("select * from event_edits")).length, 0);
  const [pending] = (await inbox()).pending;
  assert.equal(pending.original.city, "Linz");
  await as(bob);
  await assert.rejects(mutate("accept", {}, 0, pending.id), /not_allowed/);
  await as(alice);
  await mutate("accept", { city: "Forged" }, 0, pending.id);
  assert.equal(await one("select city from events"), "Vienna");
  await assert.rejects(mutate("edit", { note: "stale" }), /stale_revision/);
  await mutate("edit", { note: "Bring a laptop" }, 1);
  await mutate("edit", { status: "cancelled" }, 2);
  await as(admin);
  assert.equal((await inbox()).notices.length, 0);
  await as(bob);
  const notices = (await inbox()).notices;
  assert.deepEqual(notices.map((n) => n.kind).sort(), [
    "accepted",
    "cancelled",
    "changed",
  ]);
  await as(alice);
  await inbox(notices[0].id);
  await as(bob);
  assert.ok((await inbox()).notices.every((n) => !n.seen));
  assert.equal(
    (await inbox(notices[0].id)).notices.filter((n) => n.seen).length,
    1,
  );
  await assert.rejects(
    rows("update event_notices set seen=true"),
    /permission denied/,
  );
  await assert.rejects(
    rows("update events set visible=true"),
    /permission denied/,
  );
  await mutate("suggest", { venue: "Campus" }, 3);
  await as(admin);
  const queue = await one<{ id: string }[]>("select pending_edits(true)");
  await mutate("decline", {}, 3, queue[0].id);
  await as(bob);
  assert.ok((await inbox()).notices.some((n) => n.kind === "declined"));
  await mutate("suggest", { venue: "Campus" }, 3);
  await as(alice);
  await mutate(
    "edit",
    {
      status: "scheduled",
      kind: "application",
      due: new Date(Date.now() + 3600000).toISOString(),
    },
    3,
  );
  await as(bob);
  assert.ok((await inbox()).notices.some((n) => n.kind === "superseded"));
  const reminders = (await inbox()).notices.filter(
    (n) => n.kind === "deadline",
  );
  assert.equal(reminders.length, 1);
  assert.ok(
    (await inbox(reminders[0].id)).notices.find((n) => n.kind === "deadline")
      ?.seen,
  );
  await rows("delete from reactions");
  assert.ok(!(await inbox()).notices.some((n) => n.kind === "deadline"));
  await db.exec("reset role; update events set visible=false");
  await as(bob);
  assert.equal((await inbox()).notices.length, 0);
  await assert.rejects(mutate("suggest", { city: "Madrid" }, 4), /unavailable/);
});

test("only the credited author can delete a post and free its source for reimport", async (t) => {
  const { db, as, one, rows } = await setup(t);
  const url = "https://example.org/1";
  const secondSlot = id(44);
  const remove = (revision = 0, target = event) =>
    one(`select delete_post('${target}',${revision})`);
  await db.exec(`
    select set_config('request.headers',json_build_object('x-iventz-import',value)::text,false) from iventz_private.import_key;
    insert into submissions(user_id,url,event_id,status,note) values
      ('${alice}','${url}','${event}','published','owner'),
      ('${bob}','${url}','${event}','linked','my private note');
    insert into submissions(user_id,url,status,reason,candidates)
      values ('${bob}','https://example.org/extra','pending','possible_match','[{"id":"${event}","title":"Lab"}]');
    insert into occurrences(id,event_id,"start") values ('${secondSlot}','${event}',now()+interval '2 days');
    insert into reactions values ('${bob}','${slot}','save'),('${alice}','${secondSlot}','going');
    insert into event_notices(user_id,occurrence_id,kind) values ('${bob}','${slot}','changed');
    update events set author_key=(select public_id from profiles where user_id='${alice}') where id='${draft}';
    update profiles set alias='Alice' where user_id='${bob}';
  `);
  await as(null);
  await assert.rejects(remove(), /permission denied/);
  await as(admin);
  await assert.rejects(remove(), /unavailable/);
  await as(bob);
  await one(
    `select change_event('${slot}',0,'suggest','{"city":"Vienna"}','Club confirmed')`,
  );
  await one(`select report_content('${event}','incorrect')`);
  await assert.rejects(remove(), /unavailable/);
  await as(alice);
  await assert.rejects(
    rows(`delete from events where id='${event}'`),
    /permission denied/,
  );
  await assert.rejects(remove(0, draft), /unavailable/);
  await assert.rejects(remove(1), /stale_revision/);
  assert.equal(await one("select count(*)::int from occurrences"), 2);
  await remove();
  await assert.rejects(remove(), /unavailable/);
  assert.equal(await one("select count(*)::int from submissions"), 0);
  await db.exec("reset role");
  for (const table of [
    "occurrences",
    "comments",
    "reactions",
    "event_edits",
    "event_notices",
    "reports",
  ]) {
    assert.equal(await one(`select count(*)::int from ${table}`), 0, table);
  }
  assert.equal(await one("select id from events"), draft);
  await as(bob);
  assert.equal(
    await one(`select note from submissions where url='${url}'`),
    "my private note",
  );
  assert.equal(
    await one(
      "select count(*)::int from submissions where status='pending' and event_id is null and candidates='[]'",
    ),
    2,
  );
  for (const member of [alice, bob]) {
    await as(member);
    assert.equal(
      await one(`select import_link('start','${url}')->>'process'`),
      "true",
    );
  }
});
