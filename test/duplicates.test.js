import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { transferredFromLists, daysToCover } from '../src/lib/convert.js';
import { getTransferred, markTransferred, addTransferred, unmarkTransferred } from '../src/lib/storage.js';
import { createAvif } from '../src/lib/avif.js';

let store;
globalThis.chrome = { storage: { local: { get: async (k) => ({ [k]: structuredClone(store[k]) }), set: async (o) => Object.assign(store, structuredClone(o)) } } };
beforeEach(() => (store = {}));

const NOTE = 'Převedeno z eBirdu: https://ebird.org/checklist/';

test('přenesené checklisty se poznají z poznámky', () => {
  assert.deepEqual(transferredFromLists([
    { publicId: 'a', note: `${NOTE}S403294570` },
    { publicId: 'b', note: `Mlha do devíti. ${NOTE}S403271832, doplněno hnízdění.` },
    { publicId: 'c', note: '' },
    { publicId: 'd', note: null },
    { publicId: 'e' },
    { publicId: 'f', note: 'viz https://ebird.org/checklist/S111111111' }, // odkaz bez našeho textu nestačí
    { publicId: 'g', note: `${NOTE}S403294570` }, // starší kopie, platí nejnovější
  ]), { S403294570: 'a', S403271832: 'b' });
});

test('doplnění z AVIFu nepřepíše existující záznamy', async () => {
  await markTransferred('S1', 'puvodni');
  const before = (await getTransferred()).S1;
  await addTransferred({ S1: 'jiny', S2: 'novy' });
  const t = await getTransferred();
  assert.deepEqual(t.S1, before);
  assert.equal(t.S2.publicId, 'novy');
  await unmarkTransferred('S1');
  assert.deepEqual(Object.keys(await getTransferred()), ['S2']);
});

test('období kontroly pokryje nejstarší checklist', () => {
  const today = new Date('2026-10-20T10:00:00Z');
  assert.deepEqual(daysToCover(['2026-10-20 09:35', '2026-10-10'], today), { days: 13, complete: true });
  assert.equal(daysToCover(['2024-10-20'], today).complete, true);
  assert.deepEqual(daysToCover(['1990-05-01'], today), { days: 9999, complete: false });
});

test('kontrola projde všechny stránky a chyba na kterékoli z nich ji zastaví', async () => {
  const pages = [];
  const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
  const avif = (failOn) => createAvif({ access_token: 'a' }, null, async (url, init) => {
    const { page, filter } = JSON.parse(init.body);
    pages.push([page, filter.dateNDays]);
    return page === failOn ? reply({}, 500) : reply({ items: [{ publicId: `p${page}` }], pageCount: 3 });
  });
  assert.deepEqual((await avif().allMyLists(40)).map((l) => l.publicId), ['p1', 'p2', 'p3']);
  assert.deepEqual(pages, [[1, 40], [2, 40], [3, 40]]);
  await assert.rejects(avif(2).allMyLists(40));
});
