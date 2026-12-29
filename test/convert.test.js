import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checklistToAvif, avifListToEbirdRows, rowsToCsv, parseChecklistIds, convertCount, isValidAvifCount, missingSpecies, addableSpecies, isListed, listType, parseCoordinates, placeFields } from '../src/lib/convert.js';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const taxonomy = json('../data/taxonomy.json');
const checklist = json('./fixtures/ebird-checklist.json');
const feed = json('./fixtures/ebird-feed.json');
const avifList = json('./fixtures/avif-list.json');

test('ID checklistů z textu i odkazů', () => {
  assert.deepEqual(parseChecklistIds('https://ebird.org/checklist/S403294570, S1234567 S403294570'), ['S403294570', 'S1234567']);
});

test('formáty počtu pro AVIF', () => {
  for (const ok of ['35', 'min 300', 'min. 12', 'cca 40', 'max 11', '>5', '<10', '12-25', '12 – 25']) assert.ok(isValidAvifCount(ok), ok);
  for (const bad of ['', 'X', 'hodně', 'min', '300+', 'cca']) assert.ok(!isValidAvifCount(bad), bad);
});

test('počty', () => {
  assert.equal(convertCount('12'), '12');
  assert.equal(convertCount('X'), null); // „X“ se ukládá bez počtu
  assert.equal(convertCount(''), null);
});

test('eBird checklist → AVIF seznam', () => {
  const loc = feed.find((f) => f.subId === checklist.subId).loc;
  const { payload, unmatched } = checklistToAvif(checklist, loc, 6046370, taxonomy, '0.1.0');
  assert.deepEqual(unmatched, []);
  assert.equal(payload.date, '2026-10-18');
  assert.equal(payload.timeStart, '09:35');
  assert.equal(payload.timeEnd, '10:31'); // 0,933 h = 56 min
  assert.equal(payload.type, 'complete');
  assert.equal(payload.observationMode, 'area');
  assert.equal(payload.distanceCovered, 3459);
  assert.equal(payload.observersNumber, 2);
  assert.equal(payload.municipalityPartId, 6046370);
  assert.equal(payload.items.length, checklist.obs.length);
  // „X“ se posílá bez počtu, číslo beze změny
  const swan = payload.items.find((i) => i.taxonId === taxonomy.e2a.mutswa);
  assert.equal(swan.count, '1');
  assert.ok(!('count' in payload.items.find((i) => i.taxonId === taxonomy.e2a.gragoo)));
  assert.match(payload.note, /S403294570/);
  // položky s „X“ jsou označené pro nápovědu v náhledu
  const { presentOnly } = checklistToAvif(checklist, loc, 6046370, taxonomy);
  assert.equal(presentOnly.length, checklist.obs.filter((o) => o.howManyStr === 'X').length);
  for (const i of presentOnly) assert.ok(!('count' in payload.items[i]));
});

test('nespárovaný druh udělá seznam neúplným', () => {
  const cl = { ...checklist, obs: [...checklist.obs, { speciesCode: 'x00992', howManyStr: '1' }] };
  const { payload, unmatched } = checklistToAvif(cl, { latitude: 49, longitude: 16, name: 'x' }, 1, taxonomy);
  assert.deepEqual(unmatched, ['x00992']);
  assert.equal(payload.type, 'partial');
});

const PLACE = { latitude: 49, longitude: 16, name: 'x' };
const sensitive = json('./fixtures/ebird-sensitive.json');
const convert = (cl, loc = PLACE) => checklistToAvif(cl, loc, 1, taxonomy);

test('skryté druhy: seznam je kompletní až po doplnění všech nebo po potvrzení', () => {
  const c = convert(sensitive);
  assert.equal(c.missing, 2);
  assert.equal(c.payload.type, 'partial');
  assert.equal(listType(c, { added: 1 }), 'partial');
  assert.equal(listType(c, { added: 2 }), 'complete');
  assert.equal(listType(c, { confirmed: true }), 'complete');
  // co nenahlásil jako kompletní pozorovatel, kompletní nebude ani po potvrzení
  for (const change of [{ allObsReported: false }, { protocolId: 'P20' }]) assert.equal(listType(convert({ ...sensitive, ...change }), { added: 2, confirmed: true }), 'partial');
});

test('checklist bez skrytých druhů je kompletní', () => {
  const c = convert(checklist);
  assert.equal(c.missing, 0);
  assert.equal(c.payload.type, 'complete');
});

test('viditelné druhy se počítají jako v eBirdu', () => {
  const missing = (numSpecies, ...codes) => missingSpecies({ numSpecies, obs: codes.map((speciesCode) => ({ speciesCode })) }, taxonomy);
  assert.equal(missing(2, 'gragoo', 'gragoo2'), 1); // druh a jeho poddruh
  assert.equal(missing(1, 'gragoo', 'anser1', 'y00743', 'x00992'), 0); // spuh, slash, hybrid
  assert.equal(missing(1, 'anser1', 'y00743', 'x00992'), 1);
  assert.equal(taxonomy.e2a.ostric2, undefined);
  assert.equal(missing(1, 'ostric2'), 0); // nespárovaný druh je vidět
  assert.equal(missing(1, 'neznamy'), 1);
  assert.equal(missing(1, 'gragoo', 'mutswa'), 0); // nikdy záporné
});

test('platí vyšší numSpecies z checklistu a denního přehledu', () => {
  assert.equal(convert(sensitive, { ...PLACE, numSpecies: 5 }).missing, 3);
  assert.equal(convert(sensitive, { ...PLACE, numSpecies: 2 }).missing, 2);
  assert.equal(convert({ ...sensitive, numSpecies: undefined }, { ...PLACE, numSpecies: 3 }).missing, 1);
});

test('bez numSpecies není seznam kompletní, dokud to uživatel nepotvrdí', () => {
  const c = convert({ ...sensitive, numSpecies: undefined });
  assert.equal(c.missing, null);
  assert.equal(c.payload.type, 'partial');
  assert.equal(listType(c, { added: 5 }), 'partial');
  assert.equal(listType(c, { confirmed: true }), 'complete');
});

test('doplnit jde jen druh, který v seznamu ještě není', () => {
  const addable = addableSpecies(taxonomy);
  const { items } = convert(sensitive).payload;
  for (const name of ['tetřev hlušec', 'raroh velký']) assert.equal(isListed(addable.get(name), items, sensitive, taxonomy), false, name);
  assert.equal(isListed(addable.get('husa velká'), items, sensitive, taxonomy), true);
  assert.equal(isListed(addable.get('raroh velký'), [...items, { taxonId: addable.get('raroh velký') }], sensitive, taxonomy), true);
  assert.equal(addable.get('kachna domácí'), undefined);
  assert.equal(addable.get('sokol'), undefined); // rod
});

test('čtení souřadnic', () => {
  const lednice = { latitude: 48.8277, longitude: 16.9853 };
  for (const ok of ['48.8277, 16.9853', '48.8277,16.9853', '  48.8277 ,  16.9853 ', '48.8277 16.9853', '48.8277; 16.9853']) assert.deepEqual(parseCoordinates(ok), lednice, ok);
  assert.deepEqual(parseCoordinates('-33, -70.5'), { latitude: -33, longitude: -70.5 });
  for (const bad of ['', undefined, '48.8277', 'Lednice', '48.8277, 16.9853, 3', '48,8277, 16,9853', '48.8277N, 16.9853E']) assert.equal(parseCoordinates(bad), null, bad);
  for (const out of ['91, 16', '-90.1, 16', '48, 181', '48, -180.5']) assert.equal(parseCoordinates(out), null, out);
});

test('checklist bez polohy jde převést a polohu doplnit později', () => {
  const { payload, missing } = convert(sensitive, null);
  assert.equal(missing, 2);
  assert.equal(payload.items.length, 2);
  assert.ok(!('coordinates' in payload));
  assert.deepEqual({ ...payload, ...placeFields(PLACE, 1) }, convert(sensitive).payload);
});

test('AVIF seznam → CSV pro eBird', () => {
  const { rows, unmatched } = avifListToEbirdRows(avifList, 'Ústecký kraj', taxonomy);
  assert.deepEqual(unmatched, []);
  assert.equal(rows.length, avifList.items.length);
  for (const r of rows) assert.equal(r.length, 19);
  assert.equal(rows[0][8], '10/19/2026');
  assert.equal(rows[0][10], 'US');
  assert.equal(rows[0][12], 'Stationary');
  assert.equal(rows[0][14], 26);
  assert.equal(rows[0][15], 'Y');
  assert.ok(rowsToCsv(rows).endsWith('\r\n'));
  // prázdný počet i „min 1“ (eBirdí „X“ do verze 1.1.0) se vrací jako „X“, ostatní „min N“ jako N
  const one = (count) => avifListToEbirdRows({ ...avifList, items: [{ taxonId: 807, count }] }, '', taxonomy).rows[0][3];
  assert.equal(one('min 1'), 'X');
  assert.equal(one(undefined), 'X');
  assert.equal(one(''), 'X');
  assert.equal(one('min 12'), '12');
});

test('párování běžných druhů oběma směry', () => {
  assert.equal(taxonomy.avif[taxonomy.e2a.gretit1][0], 'sýkora koňadra');
  assert.equal(taxonomy.avif[taxonomy.e2a.y00696][0], 'sýkora babka/lužní');
  assert.equal(taxonomy.ebird[taxonomy.a2e[807]][0], 'Great Tit');
});
