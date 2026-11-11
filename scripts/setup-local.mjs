#!/usr/bin/env node
/**
 * Starts the local MedConnect environment with one command: `npm run setup:local`
 *  1. creates the missing .env files from .env.example
 *  2. starts PostgreSQL + Inbucket (docker compose) and waits until they are healthy
 *  3. generates the Prisma client, syncs the schema and runs the seed
 *
 * It can be run many times without breaking anything.
 * NOTE: we use `db:push` (like the CI) until the Prisma migrations cover all the tables.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd: root, stdio: 'inherit' });
};

for (const dir of ['apps/api', 'apps/web']) {
  const example = join(root, dir, '.env.example');
  const target = join(root, dir, '.env');
  if (existsSync(example) && !existsSync(target)) {
    copyFileSync(example, target);
    console.log(`Created ${dir}/.env from .env.example`);
  }
}

run('docker compose -f docker/docker-compose.yml up -d --wait');
run('npm run build:shared');
run('npm run db:generate --workspace=@medconnect/api');
run('npm run db:push --workspace=@medconnect/api');
run('npm run db:seed');

console.log('\nLocal environment is ready.');
console.log('  API:      npm run dev:api  ->  http://localhost:4000/api/docs');
console.log('  Web:      npm run dev:web  ->  http://localhost:5173');
console.log('  Emails:    http://localhost:9000');
