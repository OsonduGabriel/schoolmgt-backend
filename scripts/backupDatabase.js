// Saves a copy of the whole database to backups/pandaedu-<date>.dump.
//
//   DATABASE_URL=<Render EXTERNAL database URL> npm run backup
//
// Needs pg_dump (PostgreSQL client tools, same major version as the server or newer).
// If it is not on your PATH, set PG_DUMP to its full path.
//
// .env is deliberately NOT read: you must say which database you are backing up.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function fail(message) {
  console.error(`Backup failed: ${message}`);
  process.exit(1);
}

let url;
try {
  url = new URL(process.env.DATABASE_URL);
} catch {
  fail("set DATABASE_URL to the database to back up (on Render, the External Database URL).");
}

const local = ["localhost", "127.0.0.1"].includes(url.hostname);
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "backups");
mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const file = path.join(dir, `pandaedu-${stamp}.dump`);

// the connection details go in environment variables, so the password is not on the command line
const env = {
  ...process.env,
  PGHOST: url.hostname,
  PGPORT: url.port || "5432",
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  PGSSLMODE: process.env.PGSSLMODE || (local ? "prefer" : "require"),
};

const run = spawnSync(process.env.PG_DUMP || "pg_dump", ["--format=custom", "--no-owner", "--no-privileges", `--file=${file}`], {
  env,
  stdio: "inherit",
});

if (run.error?.code === "ENOENT") fail("pg_dump was not found. Install the PostgreSQL client tools or set PG_DUMP (see README).");
if (run.error || run.status !== 0) {
  rmSync(file, { force: true }); // never leave a half-written backup behind
  fail(run.error?.message || "pg_dump reported an error (above).");
}

console.log(`Backup saved: ${file} (${Math.round(statSync(file).size / 1024)} KB)`);
console.log("It holds student data and password hashes. Keep it private and copy it somewhere off this computer.");
