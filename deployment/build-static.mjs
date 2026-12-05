import { copyFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

// Only public assets belong in the static release directory.
const files = [
  'index.html', 'manifest.webmanifest', 'sw.js', 'assets/icon.svg', 'robots.txt',
  'workspace.html', 'workspace.css', 'workspace.mjs',
  'academy.html', 'academy.css', 'academy.mjs', 'academy-content.mjs', 'lib/academy.mjs',
  'qualification.html', 'qualification.mjs', 'lib/qualification.mjs',
  'sales.html','sales.css','sales.mjs',
  'settings.html','settings.mjs',
  'self.html','self.css','self.mjs','finance.html','finance.css','finance.mjs',
  'operations.html','operations.css','operations.mjs',
  'planning.html', 'planning.css', 'planning.mjs', 'documents.html', 'documents.mjs'
];

for (const file of files) {
  const destination = 'dist/' + file;
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(file, destination);
}
console.log('Packaged ' + files.length + ' public assets in dist/');
