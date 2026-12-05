// Writes docs/STATUS-CHECKLIST.md from content/status.json (single source of truth).
// Usage: node tools/status-md.mjs
import {readFileSync, writeFileSync} from 'node:fs';
import {summarize, marks, labels, bar} from '../lib/status.mjs';

const s = summarize(JSON.parse(readFileSync(new URL('../content/status.json', import.meta.url), 'utf8')));
const lines = [
  '# NAOMIX PRO — чек-листа: што е готово, а што не', '',
  `Ажурирано: ${s.updated} · верзија ${s.version} · живо на ${s.site} · репо \`${s.repo}\`, гранка \`main\`.`,
  'Основа: Master Prompt V5.0, STEP 01–05 и барањата од разговорите.', '',
  '> Оваа датотека се генерира од `content/status.json` со `node tools/status-md.mjs`. Менувај го JSON-от, не оваа датотека. Истата мапа е и во апликацијата: https://naomix.pro/status.html', '',
  'Ознаки: ' + Object.keys(marks).map(k => `${marks[k]} ${labels[k]}`).join(' · '), '',
  `Напредокот се пресметува автоматски: ✅ = 1, 🟢 = 0,8, 🟡 = 0,5, ⛔/⬜ = 0. ⚠️ не се брои.`, '',
  `## Мапа на напредок — вкупно **${s.percent} %**`, '',
  `${s.counts.done || 0} готово · ${s.counts.ok || 0} непроверено · ${s.counts.partial || 0} делумно · ${s.counts.blocked || 0} блокирано · ${s.counts.todo || 0} отворено`, '',
  '| Дел | Напредок | % |', '|---|---|---|'
];
for (const g of s.groups) for (const m of g.modules) lines.push(`| ${m.title} | \`${bar(m.percent)}\` | ${m.percent} |`);
lines.push('');
for (const g of s.groups) {
  lines.push('---', '', `## ${g.title} — ${g.percent} %`, '');
  if (g.note) lines.push(g.note, '');
  for (const m of g.modules) {
    if (g.modules.length > 1) lines.push(`### ${m.title} — ${m.percent} %`);
    for (const i of m.items) {
      lines.push(`- ${marks[i.s]} ${i.t}`);
      for (const sub of i.sub || []) lines.push(`  - ${sub}`);
    }
    lines.push('');
  }
}
lines.push('---', '', '## Следни чекори (по ред)', '', ...s.next.map((n, i) => `${i + 1}. ${n}`), '');
writeFileSync(new URL('../docs/STATUS-CHECKLIST.md', import.meta.url), lines.join('\n'));
console.log(`STATUS-CHECKLIST.md: ${s.percent} % over ${Object.values(s.counts).reduce((a, b) => a + b, 0)} items`);
