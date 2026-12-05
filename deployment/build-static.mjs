// Builds dist/: everything in web/ plus the shared browser modules. Server code,
// database files, content sources and secrets never go into dist/.
import {cp, rm, mkdir, copyFile, readdir} from 'node:fs/promises';

await rm('dist', {recursive: true, force: true});
await cp('web', 'dist', {recursive: true});
await mkdir('dist/lib', {recursive: true});
for (const file of ['academy.mjs', 'qualification.mjs', 'training.mjs', 'pv.mjs', 'billing.mjs', 'partners.mjs', 'status.mjs', 'kpi.mjs', 'strategy.mjs', 'finance.mjs', 'crm.mjs', 'plan.mjs', 'compliance.mjs', 'xrechnung.mjs']) await copyFile('lib/' + file, 'dist/lib/' + file);
await copyFile('content/academy-content.mjs', 'dist/academy-content.mjs');
async function count(dir) {
  let n = 0;
  for (const e of await readdir(dir, {withFileTypes: true})) n += e.isDirectory() ? await count(dir + '/' + e.name) : 1;
  return n;
}
console.log('Packaged ' + await count('dist') + ' public assets in dist/');
