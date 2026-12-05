# Deploying NAOMIX PRO

The target is naomix.pro. The production environment must provide Node 22, PostgreSQL, HTTPS, a reverse proxy and a working database backup destination. The connected Hostinger Mail integration cannot provision these hosting resources.

1. Check out the tested release commit. Install dependencies with npm ci when a lockfile is present, otherwise npm install. Run npm test and npm run build.
2. On a new PostgreSQL database apply database/migrations/*.postgresql.sql in filename order with psql -v ON_ERROR_STOP=1. On upgrade, back up the database and apply only pending migrations. Each migration runs inside a transaction.
3. Set DATABASE_URL and APP_ORIGIN=https://naomix.pro through the hosting secret store. Set PORT to an unused loopback backend port. Supply OWNER_EMAIL and OWNER_PASSWORD temporarily, run npm run bootstrap once, then remove the bootstrap variables. Keep database and application credentials outside the web root.
4. Start npm start under a process manager. Configure the HTTPS virtual host for naomix.pro to forward /api/v1/* and /health to the loopback Node service. Serve files from dist only. Set workspace.html as the default document. The explicit index.html URL serves the legacy local demo. Disable directory listings and add X-Robots-Tag noindex. Forward same-origin requests without rewriting the Origin header.
5. Check GET /health, login, owner-only data isolation, stale-write rejection, logout and a restore to a separate database. Use the private workspace for real data. The legacy demo uses browser storage.
6. Retain the previous code artifact. Before applying an incompatible migration, determine the acceptable recovery point. Restore into a separate database, verify it, and switch the connection during a maintenance window.

A working cloud preview does not confirm the runtime, DNS, certificate or backups on the production hosting account.
