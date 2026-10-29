import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getSettings, saveSettings, isAvifSession, saveAvifTokens } from '../src/lib/storage.js';
import { createAvif } from '../src/lib/avif.js';

// Stejné úložiště sdílené „kartami“, jako chrome.storage.local
let store;
globalThis.chrome = { storage: { local: { get: async (k) => ({ [k]: structuredClone(store[k]) }), set: async (o) => Object.assign(store, structuredClone(o)) } } };
beforeEach(() => (store = {}));

const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

test('stará karta po přihlášení jiného účtu neuloží své obnovené tokeny', async () => {
  await saveSettings({ avifTokens: { access_token: 'a', refresh_token: 'ra' }, avifName: 'A', avifSession: 'sA' });
  // v jiné kartě odhlášení a přihlášení účtu B
  await saveSettings({ avifTokens: null, avifName: null, avifSession: null });
  await saveSettings({ avifTokens: { access_token: 'b', refresh_token: 'rb' }, avifName: 'B', avifSession: 'sB' });

  assert.equal(await saveAvifTokens('sA', { access_token: 'a2', refresh_token: 'ra2' }), false);
  assert.deepEqual(await getSettings(), { avifTokens: { access_token: 'b', refresh_token: 'rb' }, avifName: 'B', avifSession: 'sB' });
  assert.equal(await isAvifSession('sA'), false);
  assert.equal(await saveAvifTokens('sB', { access_token: 'b2', refresh_token: 'rb' }), true);
  assert.equal((await getSettings()).avifTokens.access_token, 'b2');
});

test('po odhlášení klient staré karty nic nepošle ani neobnoví token', async () => {
  await saveSettings({ avifTokens: { access_token: 'a', refresh_token: 'ra' }, avifSession: 'sA' });
  const calls = [];
  const check = async () => {
    if (!(await isAvifSession('sA'))) throw new Error('relace se změnila');
  };
  const avif = createAvif({ access_token: 'a', refresh_token: 'ra' }, () => {}, async (url) => {
    calls.push(url);
    return reply({}, 401);
  }, { check });
  await saveSettings({ avifTokens: null, avifName: null, avifSession: null });
  await assert.rejects(avif.createList({}), /relace se změnila/);
  await assert.rejects(avif.identity(), /relace se změnila/);
  assert.deepEqual(calls, []);
});

test('když se relace změní během obnovy tokenu, uložení selže a požadavek se nezopakuje', async () => {
  await saveSettings({ avifTokens: { access_token: 'a', refresh_token: 'ra' }, avifSession: 'sA' });
  const calls = [];
  const avif = createAvif(
    { access_token: 'a', refresh_token: 'ra' },
    async (t) => {
      if (!(await saveAvifTokens('sA', t))) throw new Error('relace se změnila');
    },
    async (url) => {
      calls.push(url);
      if (url.endsWith('/refresh')) {
        // mezitím se v jiné kartě přihlásil účet B
        await saveSettings({ avifTokens: { access_token: 'b', refresh_token: 'rb' }, avifSession: 'sB' });
        return reply({ access_token: 'a2', refresh_token: 'ra2' });
      }
      return reply({}, 401);
    },
  );
  await assert.rejects(avif.createList({}), /relace se změnila/);
  assert.equal(calls.length, 2); // první pokus + obnova, druhý pokus už ne
  assert.equal((await getSettings()).avifTokens.access_token, 'b');
});
