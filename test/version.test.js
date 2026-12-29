import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const version = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')).version;

test('manifest.json a package.json mají stejnou verzi', () => {
  assert.equal(version('../manifest.json'), version('../package.json'));
});
