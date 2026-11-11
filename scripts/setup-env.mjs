// Creează fișierele de mediu locale din șabloanele `.env.example`.
// Nu suprascrie niciodată un fișier existent. Funcționează pe Windows, macOS și Linux.
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const targets = [
  { from: 'apps/api/.env.example', to: 'apps/api/.env' },
  { from: 'apps/web/.env.example', to: 'apps/web/.env.local' },
];

for (const { from, to } of targets) {
  const source = join(root, from);
  const destination = join(root, to);

  if (existsSync(destination)) {
    console.log(`= ${to} există deja, nu a fost modificat`);
    continue;
  }

  copyFileSync(source, destination);
  console.log(`+ ${to} creat din ${from}`);
}
