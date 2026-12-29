import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countedSpecies } from '../src/lib/taxonomy-build.js';

const { species, e2a, a2e, avif } = JSON.parse(readFileSync(new URL('../data/taxonomy.json', import.meta.url), 'utf8'));

test('jako který druh eBird taxon počítá', () => {
  assert.equal(countedSpecies({ speciesCode: 'gragoo', category: 'species' }), 'gragoo');
  for (const category of ['issf', 'form', 'intergrade']) assert.equal(countedSpecies({ speciesCode: 'x', category, reportAs: 'gragoo' }), 'gragoo');
  for (const category of ['spuh', 'slash', 'hybrid', 'form']) assert.equal(countedSpecies({ speciesCode: 'x', category }), null);
  assert.equal(countedSpecies({ speciesCode: 'gragoo1', category: 'domestic', reportAs: 'gragoo' }), null); // není jisté, jestli ji eBird počítá
});

test('tabulka zná i druhy bez protějšku v AVIFu a skryté citlivé druhy', () => {
  assert.equal(species.gretit1, 'gretit1');
  assert.equal(species.gragoo2, 'gragoo');
  assert.equal(species.ostric2, 'ostric2');
  assert.equal(e2a.ostric2, undefined);
  for (const code of ['wescap1', 'sakfal1']) assert.equal(species[code], code);
  for (const code of ['y00743', 'anser1', 'x00992', 'gragoo1']) assert.equal(species[code], undefined);
});

test('druhy, které eBird přesunul do jiného rodu, zůstávají spárované', () => {
  for (const [code, name] of Object.entries({
    winwre4: 'střízlík obecný', reebun: 'strnad rákosní', yebbun: 'strnad obojkový', litbun: 'strnad malinký',
    rusbun: 'strnad tajgový', rehbun1: 'strnad hnědohlavý', blhbun1: 'strnad černohlavý',
  })) {
    assert.equal(avif[e2a[code]][0], name);
    assert.equal(a2e[e2a[code]], code);
  }
});
