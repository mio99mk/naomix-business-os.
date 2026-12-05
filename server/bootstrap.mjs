import {randomUUID} from 'node:crypto';
import {hashPassword} from './auth.mjs';

// Creates the single owner with a personal and a company workspace.
// Does nothing once any user exists, so the variables cannot reset an account.
export async function bootstrapOwner(pool, email, password) {
  if (!email || !password) return false;
  const hash = await hashPassword(password);
  return pool.transaction(async db => {
    await db.query("SELECT GET_LOCK('naomix_bootstrap', 10)");
    try {
      if ((await db.query('SELECT 1 FROM users LIMIT 1')).rowCount) return false;
      const id = randomUUID();
      await db.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)', [id, email.trim().toLowerCase(), hash]);
      for (const [kind, name] of [['personal', 'Лично'], ['company', 'NAOMIX s.r.o.']]) {
        const workspace = randomUUID();
        await db.query('INSERT INTO workspaces(id,kind,name) VALUES(?,?,?)', [workspace, kind, name]);
        await db.query("INSERT INTO memberships VALUES(?,?,'owner')", [id, workspace]);
      }
      return true;
    } finally {
      await db.query("SELECT RELEASE_LOCK('naomix_bootstrap')");
    }
  });
}

// CLI: node server/bootstrap.mjs (applies migrations first).
if (import.meta.url === `file://${process.argv[1]}`) {
  const {createPool, migrate} = await import('./db.mjs');
  const pool = createPool();
  try {
    await migrate(pool, console.log);
    console.log(await bootstrapOwner(pool, process.env.OWNER_EMAIL, process.env.OWNER_PASSWORD) ? 'Owner initialized' : 'Owner already exists or variables missing');
  } finally { await pool.end(); }
}
