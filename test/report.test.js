import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, redact, isReportable, browserLabel } from '../src/lib/report.js';
import { plural, countLists } from '../src/lib/text.js';

const items = { version: '1.1.0', browser: 'Chrome 143, macOS', tab: 'eBird → AVIF', error: 'Určení obce selhalo (503).', checklist: 'S403271832' };
const decode = (mailto) => Object.fromEntries(new URL(mailto).searchParams);

test('hlášení obsahuje jen povolené položky', () => {
  const r = buildReport({ ...items, ebirdKey: 'tajnyklic', avifName: 'Jan', avifTokens: { access_token: 'tajnytoken' } }, 'Nejde to.');
  assert.equal(r.full, `Předmět: Přelet 1.1.0: hlášení problému

Co se stalo:
Nejde to.

---
Verze: Přelet 1.1.0
Prohlížeč: Chrome 143, macOS
Záložka: eBird → AVIF
Chyba: Určení obce selhalo (503).
Checklist: S403271832
`);
  assert.ok(r.mailto.startsWith('mailto:prelet@janvalach.cz?'));
  assert.equal(decode(r.mailto).subject, r.subject);
  assert.equal(decode(r.mailto).body.replaceAll('\r\n', '\n'), r.body);
  assert.doesNotMatch(r.full + r.mailto, /tajny|Jan/);
});

test('neznámá chyba a checklist v hlášení nejsou', () => {
  const { body } = buildReport({ ...items, error: undefined, checklist: undefined }, '');
  assert.doesNotMatch(body, /Chyba:|Checklist:/);
});

test('uložený klíč i token se v chybové hlášce skryjí', () => {
  const secrets = ['klic123', 'eyJ.token', 'eyJ.token.delsi', undefined, null, ''];
  assert.equal(redact('chyba klic123 a eyJ.token.delsi, eyJ.token', secrets), 'chyba [skryto] a [skryto], [skryto]');
});

test('dlouhý text se v odkazu zkrátí, technické údaje a kopie zůstanou celé', () => {
  for (const text of ['Příliš žluťoučký kůň '.repeat(300), '🐦'.repeat(2000), 'a'.repeat(5000)]) {
    const r = buildReport(items, text);
    assert.ok(r.mailto.length <= 1900, `délka ${r.mailto.length}`);
    assert.ok(r.mailto.length > 1850); // využije skoro celé místo
    const { body } = decode(r.mailto);
    assert.match(body, /\(zkráceno\)/);
    for (const v of ['Přelet 1.1.0', items.browser, items.tab, items.error, items.checklist]) assert.ok(body.includes(v));
    assert.ok(r.full.includes(text.trim()));
    assert.doesNotMatch(r.full, /zkráceno/);
  }
});

test('tlačítko k nahlášení nemají chyby, se kterými si uživatel poradí', () => {
  for (const status of [401, 403, 429]) assert.equal(isReportable({ status }), false);
  assert.equal(isReportable({ expected: true }), false);
  assert.equal(isReportable({ status: 503 }), true);
  assert.equal(isReportable(new TypeError('Failed to fetch')), true);
});

test('název prohlížeče a systému', () => {
  const brands = [{ brand: 'Not A;Brand', version: '8' }, { brand: 'Chromium', version: '143' }, { brand: 'Google Chrome', version: '143' }];
  assert.equal(browserLabel({ userAgentData: { brands, platform: 'macOS' } }), 'Chrome 143, macOS');
  assert.equal(browserLabel({ userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0' }), 'Edge 143, Windows');
});

test('skloňování počtu seznamů', () => {
  assert.deepEqual([0, 1, 2, 4, 5, 22].map(countLists), ['0 seznamů', '1 seznam', '2 seznamy', '4 seznamy', '5 seznamů', '22 seznamů']);
  assert.equal(plural(3, 'druh', 'druhy', 'druhů'), 'druhy');
});
