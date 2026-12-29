// Přepíše verzi z package.json do manifest.json. Spouští se sama při `npm version`.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const manifest = new URL('manifest.json', root);
writeFileSync(manifest, readFileSync(manifest, 'utf8').replace(/("version": ")[^"]*"/, `$1${version}"`));
