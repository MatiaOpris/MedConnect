#!/usr/bin/env node
/**
 * Pornește mediul local MedConnect cu o singură comandă: `npm run setup:local`
 *  1. creează fișierele .env lipsă din .env.example
 *  2. pornește PostgreSQL + Inbucket (docker compose) și așteaptă să fie healthy
 *  3. generează clientul Prisma, sincronizează schema și rulează seed-ul
 *
 * Idempotent: se poate rula de oricâte ori.
 * NOTĂ: folosim `db:push` (ca în CI) până când migrațiile Prisma acoperă toate tabelele.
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
    console.log(`Creat ${dir}/.env din .env.example`);
  }
}

run('docker compose -f docker/docker-compose.yml up -d --wait');
run('npm run build:shared');
run('npm run db:generate --workspace=@medconnect/api');
run('npm run db:push --workspace=@medconnect/api');
run('npm run db:seed');

console.log('\nMediul local este gata.');
console.log('  API:      npm run dev:api  ->  http://localhost:4000/api/docs');
console.log('  Web:      npm run dev:web  ->  http://localhost:5173');
console.log('  Emailuri: http://localhost:9000');
