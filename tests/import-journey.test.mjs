import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

test('inspect reports counts and field names only, never values', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'journey-'));
  const db = new DatabaseSync(join(dir, 'fokus.sqlite'));
  db.exec("CREATE TABLE items(id INTEGER PRIMARY KEY, uid INTEGER, type TEXT, data TEXT, created INTEGER, updated INTEGER); CREATE TABLE hlog(uid INTEGER, hid TEXT, d TEXT, s TEXT, note TEXT, at TEXT, upd INTEGER)");
  db.prepare("INSERT INTO items(uid,type,data,created,updated) VALUES(1,'task',?,1,1)").run(JSON.stringify({title: 'secret task', done: false}));
  db.prepare("INSERT INTO hlog VALUES(1,'h1','2026-12-01','c','','',1)").run();
  db.close();
  process.env.JOURNEY_DATA_DIR = dir;
  const {inspectJourney} = await import('../server/import-journey.mjs');
  const r = await inspectJourney();
  assert.equal(r.fokus.items.task.count, 1);
  assert.deepEqual(r.fokus.items.task.keys.title, {string: 1});
  assert.equal(r.fokus.habits.distinctHabits, 1);
  assert.equal(r.lernen.error, 'missing');
  assert.ok(!JSON.stringify(r).includes('secret'), 'no values leak');
});
