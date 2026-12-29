import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/app.css', import.meta.url), 'utf8');

test('výběry mají vlastní šipku s odstupem od okraje, ve světlém i tmavém režimu', () => {
  const rules = [...css.matchAll(/^\s*select\s*\{([^}]*)\}/gm)].map((m) => m[1]);
  assert.equal(rules.length, 1); // jedno společné pravidlo pro všechny výběry
  assert.match(rules[0], /appearance: none/);
  assert.match(rules[0], /background-image: var\(--chevron\)/);
  assert.match(rules[0], /background-position: right 1[2-9]px center/);
  assert.match(rules[0], /padding: 0 (3[6-9]|4\d)px 0 /); // text nezajede pod šipku
  assert.equal(css.match(/--chevron: url\(/g).length, 2);
});
