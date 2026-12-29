import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getSettings, giveConsent, revokeConsent, hasConsent, saveAccount } from '../src/lib/storage.js';
import { createEbird } from '../src/lib/ebird.js';
import { createAvif, login, reverseGeocode } from '../src/lib/avif.js';

let store;
let writes;
let calls;
globalThis.chrome = {
  storage: {
    local: {
      get: async (k) => ({ [k]: structuredClone(store[k]) }),
      set: async (o) => {
        writes++;
        Object.assign(store, structuredClone(o));
      },
    },
  },
};
globalThis.fetch = async (url) => {
  calls.push(url);
  return { ok: true, status: 200, json: async () => (url.includes('/product/lists/') ? [] : { items: [], pageCount: 1 }) };
};

const ACCOUNTS = { ebirdKey: 'k', ebirdName: 'Jan', avifTokens: { access_token: 'a', refresh_token: 'r' }, avifName: 'Jan', avifSession: 's' };
const HISTORY = { transferred: { S1: { publicId: 'x', at: 'd' } }, exported: { y: 'd' } };
beforeEach(() => {
  store = structuredClone({ settings: ACCOUNTS, ...HISTORY });
  writes = 0;
  calls = [];
});

test('bez souhlasu klienti eBirdu ani AVIFu nic neodešlou a účet se neuloží', async () => {
  const ebird = createEbird('k');
  const avif = createAvif(ACCOUNTS.avifTokens);
  for (const request of [
    () => ebird.check(), () => ebird.checklist('S1'), () => ebird.findMine('Jan', 1), () => ebird.location({ subId: 'S1', obsDt: '2026-10-18', subnational1Code: 'CZ-JM' }),
    () => ebird.location({ subId: 'S1', obsDt: '2026-10-18', locId: 'L1' }),
    () => login('jan', 'heslo'), () => reverseGeocode(49, 16),
    () => avif.identity(), () => avif.createList({}), () => avif.getList('x'), () => avif.myLists(30), () => avif.allMyLists(30),
    () => saveAccount({ ebirdKey: 'jiny' }),
  ]) await assert.rejects(request(), /Bez souhlasu/);
  assert.deepEqual(calls, []);
  assert.equal(writes, 0);
});

test('souhlas zachová účty z verze 1.0.0 a doplní verzi přihlášení', async () => {
  delete store.settings.avifSession;
  await giveConsent();
  const { consent, avifSession, ...rest } = await getSettings();
  assert.equal(consent.version, 1);
  assert.ok(!Number.isNaN(Date.parse(consent.at)));
  assert.ok(avifSession);
  assert.deepEqual({ ...rest, avifSession: 's' }, ACCOUNTS);
  await createEbird('k').check();
  assert.equal(calls.length, 1);
});

test('odvolání smaže jedním zápisem účty a zachová přenesené i exportované', async () => {
  await giveConsent();
  writes = 0;
  await revokeConsent();
  assert.equal(writes, 1);
  assert.deepEqual(store, { settings: {}, ...HISTORY });
  assert.equal(hasConsent(await getSettings()), false);
});

test('odvolání během hledání ho zastaví před dalším požadavkem', async () => {
  await giveConsent();
  const search = createEbird('k', undefined, { sleep: async () => {} }).findMine('Jan', 5, new Date(), async (i) => {
    if (i === 2) store.settings = {};
  });
  await assert.rejects(search, /Bez souhlasu/);
  assert.equal(calls.length, 1);
});
