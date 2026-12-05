// Imports, sorts and cleans the vocabulary of NAOMIX Lernen (Naomix-Demo repository)
// into content/german/vocab.json for NAOMIX PRO, and writes an audit report.
// Usage: node tools/import-lernen.mjs /path/to/naomix-demo
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import wtype from './lernen-wtype.mjs';

const root = process.argv[2];
if (!root) throw Error('Usage: node tools/import-lernen.mjs /path/to/naomix-demo');
const dataDir = root + '/dist/lernen/data/';
const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('./lernen-konj.js', import.meta.url), 'utf8') + ';this.KJ=KJ;', ctx);

const courses = ['deutsch', 'g1', 'a2', 'b1', 'bau', 'alltag', 'vezbi', 'fit', 'dib'];
const levelOrder = ['A1', 'A2', 'B1', 'B2', 'C1'];
const rank = level => { const i = levelOrder.indexOf(level); return i < 0 ? 99 : i; };
const clean = s => String(s ?? '').replace(/\s+/g, ' ').replace(/\s+([,.;!?])/g, '$1').trim();
const issues = {missingTranslation: [], sameAsGerman: [], caseVariants: [], articleConflict: []};
const map = new Map();

for (const course of courses) {
  const file = dataDir + course + '.json';
  if (!fs.existsSync(file)) continue;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const lesson of data.lessons || []) {
    const level = String(lesson.level || data.level || '').match(/^[ABC][12]/)?.[0] || '';
    for (const v of lesson.vocab || []) {
      const de = clean(v.de), mk = clean(v.mk);
      if (!de) continue;
      if (!mk) { issues.missingTranslation.push(de); continue; }
      if (mk.toLowerCase() === de.toLowerCase()) issues.sameAsGerman.push(de);
      const key = de.toLowerCase();
      let item = map.get(key);
      if (!item) {
        item = {de, mk: [], level, sources: [], variants: new Set([de])};
        map.set(key, item);
      }
      item.variants.add(de);
      if (rank(level) < rank(item.level)) item.level = level;
      for (const t of mk.split(/\s*[\/;]\s*/)) if (t && !item.mk.some(x => x.toLowerCase() === t.toLowerCase())) item.mk.push(t);
      const source = `${data.short || data.title || course} · ${lesson.title}`;
      if (!item.sources.includes(source)) item.sources.push(source);
    }
  }
}

// Courses: lessons with notes, texts and exercises, copied as structured content.
fs.mkdirSync(new URL('../content/german/courses/', import.meta.url), {recursive: true});
const courseIndex = [];
for (const course of courses) {
  const file = dataDir + course + '.json';
  if (!fs.existsSync(file)) continue;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const lessons = (data.lessons || []).map(l => ({
    id: String(l.id), title: clean(l.title), sub: clean(l.sub), level: String(l.level || ''), date: l.date || '',
    notes: (l.notes || []).map(([h, rows]) => [clean(h), (rows || []).map(clean)]),
    vocab: (l.vocab || []).filter(v => clean(v.de) && clean(v.mk)).map(v => ({de: clean(v.de), mk: clean(v.mk)})),
    texts: l.texts || {},
    items: (l.items || []).filter(it => ['mc', 'gap', 'match', 'sort', 'ord', 'tf'].includes(it.k))
  }));
  fs.writeFileSync(new URL(`../content/german/courses/${course}.json`, import.meta.url), JSON.stringify({id: course, title: data.title, short: data.short || data.title, lessons}) + '\n');
  courseIndex.push({id: course, title: data.title, short: data.short || data.title, lessons: lessons.map(l => ({id: l.id, title: l.title, sub: l.sub, level: l.level, items: l.items.length, vocab: l.vocab.length}))});
}
fs.writeFileSync(new URL('../content/german/courses/index.json', import.meta.url), JSON.stringify(courseIndex, null, 1) + '\n');

const out = [];
for (const item of map.values()) {
  if (item.variants.size > 1) {
    issues.caseVariants.push([...item.variants].join(' | '));
    // Prefer the variant with an article or a capital (nouns), otherwise the first.
    item.de = [...item.variants].find(v => /^(der|die|das) [A-ZÄÖÜ]/.test(v)) || item.de;
  }
  const type = wtype({de: item.de, mk: item.mk[0]});
  const entry = {
    id: createHash('sha1').update(item.de).digest('hex').slice(0, 10),
    de: item.de, mk: item.mk.join(' / '), type, level: item.level || 'A1', sources: item.sources.slice(0, 4)
  };
  const noun = /^(der|die|das) (.+)$/.exec(item.de);
  if (noun) { entry.type = 'noun'; entry.article = noun[1]; }
  if (type === 'verb' && /^[a-zäöüß]/.test(item.de)) {
    try {
      const c = ctx.KJ.conj(item.de);
      if (c?.rows?.length) entry.verb = {ich: c.rows[0][1], er: c.rows[2][1], praet: c.praet, perfekt: c.rows[2][3], aux: c.aux, pII: c.pII, irregular: !!c.irregular, sep: c.sep || ''};
    } catch { /* not conjugable */ }
  }
  out.push(entry);
}
const typeOrder = ['noun', 'verb', 'adj', 'phrase', 'func', 'num', 'name'];
out.sort((a, b) => rank(a.level) - rank(b.level) || typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type) || a.de.replace(/^(der|die|das) /, '').localeCompare(b.de.replace(/^(der|die|das) /, ''), 'de'));
fs.writeFileSync(new URL('../content/german/vocab.json', import.meta.url), JSON.stringify(out, null, 0).replace(/},{/g, '},\n{') + '\n');

const count = (key) => out.reduce((m, x) => (m[x[key]] = (m[x[key]] || 0) + 1, m), {});
const report = `# German material audit (generated)

Source: NAOMIX Lernen, courses ${courses.join(', ')}. Generated by tools/import-lernen.mjs.

- Courses: ${courseIndex.map(c => `${c.short} (${c.lessons.length} lessons, ${c.lessons.reduce((a, l) => a + l.items, 0)} exercises)`).join(', ')}
- Unique entries after merging duplicates: **${out.length}**
- By level: ${Object.entries(count('level')).map(([k, v]) => `${k} ${v}`).join(' · ')}
- By word type: ${Object.entries(count('type')).map(([k, v]) => `${k} ${v}`).join(' · ')}
- Verbs with generated forms (Präsens er, Präteritum, Perfekt): ${out.filter(x => x.verb).length}

## Clean-up applied
- Whitespace and spacing before punctuation normalised.
- The same word from several courses was merged into one entry. All Macedonian translations were kept, separated by " / ", and the lowest level was used.
- Case variants were merged, and the noun form with article and capital letter was kept (${issues.caseVariants.length} cases).
- Sorted by level → word type → alphabet (German collation, ignoring the article).

## For manual review
- Entries without a translation, left out (${issues.missingTranslation.length}): ${issues.missingTranslation.slice(0, 40).join(', ') || 'none'}
- Translation equals the German word (${issues.sameAsGerman.length}): ${[...new Set(issues.sameAsGerman)].slice(0, 40).join(', ') || 'none'}
- Merged case variants (sample): ${issues.caseVariants.slice(0, 25).join('; ') || 'none'}
`;
fs.writeFileSync(new URL('../docs/GERMAN-MATERIAL-AUDIT.md', import.meta.url), report);
console.log(report.split('\n').slice(0, 8).join('\n'));
