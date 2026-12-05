// Where the Hostinger account keeps shared data. The Node app runs from
// /home/<user>/domains/naomix.pro/..., the PHP sites use /home/<user>/... as home.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export function accountHome() {
  if (process.env.ACCOUNT_HOME) return process.env.ACCOUNT_HOME;
  const m = /^(\/home\/[^/]+)\//.exec(fileURLToPath(import.meta.url)) || /^(\/home\/[^/]+)(\/|$)/.exec(process.cwd());
  return m ? m[1] : homedir();
}
export const journeyDataDir = () => process.env.JOURNEY_DATA_DIR || join(accountHome(), 'naomix-lernen-data');
// The naomix.eu build output: Journey's page, pdf.js, images. Read-only.
export const legacySiteRoot = () => process.env.LEGACY_SITE_ROOT || join(accountHome(), 'domains', 'naomix.eu', 'public_html');
export const proDataDir = () => process.env.PRO_DATA_DIR || join(accountHome(), 'naomix-pro-data');
// Private copy of Journey's page and assets (made by the archive step), outside any public folder.
export const journeySiteCopy = () => join(proDataDir(), 'journey-site');
// Where Journey's page is served from: the private copy once it exists, else the naomix.eu build.
export const journeySiteRoot = () => existsSync(join(journeySiteCopy(), 'journey', 'index.php')) ? journeySiteCopy() : legacySiteRoot();
