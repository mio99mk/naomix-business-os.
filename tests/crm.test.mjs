import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fill, missing, LANGS} from '../lib/crm.mjs';
test('templates fill placeholders, list the missing ones, and exist in every language', async () => {
  assert.equal(fill('Guten Tag {name}, Rechnung {nummer}', {name: 'Herr K', nummer: ''}), 'Guten Tag Herr K, Rechnung {nummer}');
  assert.deepEqual(missing('{name} {nummer} {name}', {name: 'x'}), ['nummer']);
  const T = JSON.parse(await readFile(new URL('../content/crm-templates.json', import.meta.url), 'utf8'));
  for (const t of T.templates) for (const l of LANGS) {
    assert.ok(t.texts[l]?.subject && t.texts[l]?.body, `${t.id} ${l}`);
    for (const m of `${t.texts[l].subject} ${t.texts[l].body}`.matchAll(/\{(\w+)\}/g)) assert.ok(T.vars[m[1]], `${t.id} ${l} {${m[1]}} has a label`);
  }
});
