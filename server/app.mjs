// Entry point for naomix.pro (Hostinger Node.js hosting) and local runs.
// Applies pending migrations, creates the owner on an empty database when
// OWNER_EMAIL/OWNER_PASSWORD are set, then serves dist/ and the API on PORT.
import {fileURLToPath} from 'node:url';
import {createPool, migrate} from './db.mjs';
import {bootstrapOwner} from './bootstrap.mjs';
import {createApp} from './http.mjs';
import {identityConfig} from './identity.mjs';
import {pushTick} from './journey-push.mjs';
import {backupTick} from './backup.mjs';

const {APP_ORIGIN, PORT = '3000', HOST, OWNER_EMAIL, OWNER_PASSWORD, TRUST_PROXY} = process.env;
const pool = createPool();
await migrate(pool, console.log);
if (await bootstrapOwner(pool, OWNER_EMAIL, OWNER_PASSWORD)) console.log('Owner initialized');
const distDir = fileURLToPath(new URL('../dist', import.meta.url));
const server = createApp({pool, origin: APP_ORIGIN, distDir, trustProxy: TRUST_PROXY === '1', identity: identityConfig()});
server.listen(Number(PORT), HOST, () => console.log('NAOMIX PRO listening on ' + (HOST || '*') + ':' + PORT));

// Journey push reminders: check once a minute (Berlin time); a failure is logged and retried next minute.
setInterval(() => pushTick(pool).catch(e => console.error('push tick', e.message)), 60000).unref();

// Daily database backup into the private data folder (first check after 03:00 UTC); checked every 10 minutes.
setInterval(() => backupTick(pool).catch(e => console.error('backup tick', e.message)), 600000).unref();
