// Klient eBird API 2.0 (jen čtení). Každý uživatel má vlastní klíč z https://ebird.org/api/keygen.
// Výchozí `consentFetch` bez souhlasu uživatele nic neodešle.

import { consentFetch } from './storage.js';

const BASE = 'https://api.ebird.org/v2';

// Kraje ČR v eBirdu. Když denní přehled za celou ČR narazí na strop 200, ptáme se po krajích.
export const CZ_REGIONS = ['CZ-PR', 'CZ-ST', 'CZ-JC', 'CZ-PL', 'CZ-KA', 'CZ-US', 'CZ-LI', 'CZ-KR', 'CZ-PA', 'CZ-VY', 'CZ-JM', 'CZ-OL', 'CZ-ZL', 'CZ-MO'];
const FEED_LIMIT = 200;

// eBird omezuje počet dotazů (HTTP 429). Dotazy proto posíláme po jednom s pauzou
// a po odmítnutí chvíli počkáme a zkusíme to znovu.
const PAUSE_MS = 250;
const RETRIES = 4;
const FEED_CACHE_MS = 10 * 60 * 1000;

export class EbirdError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// eBird k checklistu (zatím) neposkytl polohu. Není to chyba k nahlášení, polohu jde zadat ručně.
export class NoLocationError extends EbirdError {
  expected = true;
  constructor() {
    super('eBird k tomuto checklistu zatím neposkytl polohu. U nových checklistů to může chvíli trvat. Zkus to později, nebo zadej souřadnice.');
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createEbird(apiKey, fetchFn = consentFetch, { sleep = wait } = {}) {
  let lastCall = 0;

  // `fresh` obejde i mezipaměť prohlížeče
  async function get(path, { fresh = false } = {}) {
    for (let attempt = 0; ; attempt++) {
      const gap = lastCall + PAUSE_MS - Date.now();
      if (gap > 0) await sleep(gap);
      lastCall = Date.now();
      const res = await fetchFn(BASE + path, { headers: { 'X-eBirdApiToken': apiKey }, ...(fresh && { cache: 'no-store' }) });
      if (res.status === 401 || res.status === 403) throw new EbirdError('eBird odmítl API klíč. Zkontroluj ho v nastavení.', res.status);
      if ((res.status === 429 || res.status >= 500) && attempt < RETRIES) {
        const retryAfter = Number(res.headers?.get?.('Retry-After'));
        await sleep(retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt); // 2, 4, 8, 16 s
        continue;
      }
      if (res.status === 429) throw new EbirdError('eBird teď odmítá další dotazy (příliš mnoho najednou). Zkus to za pár minut, případně s kratším obdobím.', 429);
      if (!res.ok) throw new EbirdError(`eBird vrátil chybu ${res.status} pro ${path}`, res.status);
      return res.json();
    }
  }

  // Checklisty v regionu za jeden den (nejvýš 200). Krátkodobě si je pamatujeme,
  // aby opakované hledání a dohledání lokality neposílaly stejné dotazy znovu.
  const feedCache = new Map();
  async function feed(region, date, { fresh = false } = {}) {
    const key = `${region}/${date}`;
    const hit = feedCache.get(key);
    if (!fresh && hit && Date.now() - hit.at < FEED_CACHE_MS) return hit.data;
    const [y, m, d] = date.split('-').map(Number);
    const data = await get(`/product/lists/${region}/${y}/${m}/${d}?maxResults=${FEED_LIMIT}`, { fresh });
    feedCache.set(key, { at: Date.now(), data });
    return data;
  }

  // Všechny checklisty v ČR za den; při plném výsledku dotaz po krajích (postupně, ne naráz)
  async function czFeed(date) {
    const all = await feed('CZ', date);
    if (all.length < FEED_LIMIT) return all;
    const bySub = new Map(all.map((c) => [c.subId, c]));
    for (const r of CZ_REGIONS) for (const c of await feed(r, date)) bySub.set(c.subId, c);
    return [...bySub.values()];
  }

  return {
    // Ověření klíče: malý dotaz na taxonomii jednoho druhu
    async check() {
      await get('/ref/taxonomy/ebird?fmt=json&species=gretit1');
      return true;
    },

    checklist: (subId, options) => get(`/product/checklist/view/${subId}`, options),

    // Checklisty v ČR za posledních `days` dní podle zobrazovaného jména v eBirdu.
    // Denní přehled jiný identifikátor autora nemá a stejné jméno může mít víc lidí,
    // proto jsou výsledky označené `matchedBy: 'name'` a nesmí se brát jako ověřeně vlastní.
    // `onProgress(i, total, date)` hlásí, který den se právě prochází
    async findMine(displayName, days, today = new Date(), onProgress) {
      const name = displayName.trim().toLowerCase();
      const dates = Array.from({ length: days }, (_, i) => {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      });
      const out = [];
      for (const [i, date] of dates.entries()) {
        onProgress?.(i + 1, dates.length, date);
        for (const c of await czFeed(date)) if (c.userDisplayName?.trim().toLowerCase() === name) out.push({ ...c, matchedBy: 'name' });
      }
      return out;
    },

    // Lokalita checklistu. API detailu checklistu souřadnice nevrací, proto je hledáme
    // v denním přehledu kraje (funguje i pro soukromé lokality), u hotspotů záložně v jejich detailu.
    // Když ji eBird nemá ani tam, vyhodí NoLocationError. Chyby sítě, klíče a serveru projdou beze změny.
    // `fresh` = dotaz znovu, mimo mezipaměť.
    async location(checklist, { fresh = false } = {}) {
      const date = checklist.obsDt.slice(0, 10);
      const region = checklist.subnational1Code;
      if (region) {
        const found = (await feed(region, date, { fresh })).find((c) => c.subId === checklist.subId);
        if (found) return { name: found.loc.name, latitude: found.loc.latitude, longitude: found.loc.longitude, countryCode: found.loc.countryCode, numSpecies: found.numSpecies };
      }
      let h;
      try {
        h = await get(`/ref/hotspot/info/${checklist.locId}`, { fresh });
      } catch (e) {
        // Soukromá lokalita není hotspot: odmítnutý dotaz (4xx kromě klíče a limitu) nebo prázdná odpověď
        const refused = e.status >= 400 && e.status < 500 && ![401, 403, 429].includes(e.status);
        if (!refused && !(e instanceof SyntaxError)) throw e;
      }
      if (!Number.isFinite(h?.latitude) || !Number.isFinite(h?.longitude)) throw new NoLocationError();
      return { name: h.name, latitude: h.latitude, longitude: h.longitude, countryCode: h.countryCode };
    },
  };
}
