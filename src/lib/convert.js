// Převody dat mezi eBirdem a AVIFem. Čisté funkce bez sítě, testované v test/convert.test.js.

export const SOURCE = 'ebird-avif';

// eBird protokoly: P20 příležitostné, P21 stacionární, P22 vycházka, P23 plocha, P62 historické
const STATIONARY = 'P21';
const INCIDENTAL = 'P20';

export const checklistUrl = (subId) => `https://ebird.org/checklist/${subId}`;

// „S403294570“ z ID nebo odkazu na checklist; víc ID oddělených čímkoli
export function parseChecklistIds(text) {
  return [...new Set((text.match(/S\d{5,}/g) || []))];
}

// „48.8277, 16.9853“ → { latitude, longitude }, neplatný zápis nebo hodnota mimo rozsah → null
export function parseCoordinates(text) {
  const m = String(text ?? '').trim().match(/^(-?\d{1,3}(?:\.\d+)?)(?:\s*[,;]\s*|\s+)(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const [latitude, longitude] = [Number(m[1]), Number(m[2])];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

function addMinutes(hhmm, minutes) {
  const [h, m] = hhmm.split(':').map(Number);
  const total = h * 60 + m + Math.round(minutes);
  if (total >= 24 * 60) return null; // přes půlnoc AVIF neumí, konec vynecháme
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// Formáty počtu, které AVIF přijímá (schema_count v API v3): „35“, „cca 40“, „min 12“, „max 11“, „>5“, „<10“, „12-25“
const AVIF_COUNT = /^(?:\d{1,7}|cca ?\d{1,7}|(?:min\.?|>) ?\d{1,7}|(?:max\.?|<) ?\d{1,7}|\d{1,7} ?[-–] ?\d{1,7})$/;
export const isValidAvifCount = (s) => AVIF_COUNT.test(String(s).trim());

// eBird „howManyStr“ → AVIF count. „X“ (přítomen, bez počtu) → null, druh se uloží bez počtu.
export function convertCount(howManyStr) {
  const s = String(howManyStr ?? '').trim();
  return /^\d{1,7}$/.test(s) ? s : null;
}
const isPresentOnly = (howManyStr) => String(howManyStr ?? '').trim().toUpperCase() === 'X';

// ---------- skryté citlivé druhy ----------

// Různé druhy, které checklist ukazuje, tak jak je počítá eBird: poddruh a jeho druh jednou, „sp.“, dvojice
// a hybridy vůbec. Neznámý kód se nepočítá, zbytečné upozornění je lepší než přehlédnutý druh.
export const visibleSpecies = (obs, taxonomy) => new Set((obs || []).map((o) => taxonomy.species[o.speciesCode]).filter(Boolean));

/**
 * Kolik druhů eBird v checklistu skryl. Citlivé druhy přes API nevydá, ale do `numSpecies` je započítá.
 * @param feedNumSpecies `numSpecies` z denního přehledu, když ho známe; platí vyšší z obou hodnot
 * @returns {number|null} null = počet druhů chybí, nejde ověřit
 */
export function missingSpecies(checklist, taxonomy, feedNumSpecies) {
  const totals = [checklist.numSpecies, feedNumSpecies].filter(Number.isInteger);
  if (!totals.length) return null;
  return Math.max(0, Math.max(...totals) - visibleSpecies(checklist.obs, taxonomy).size);
}

// Taxony AVIFu, které jde doplnit jako skrytý druh: české jméno malými písmeny → taxonId.
// Rody, dvojice a domácí formy v nabídce nejsou, eBird je jako druh nepočítá.
export function addableSpecies(taxonomy) {
  const ids = Object.keys(taxonomy.avif).filter((id) => taxonomy.species[taxonomy.a2e[id]]);
  return new Map(ids.map((id) => [taxonomy.avif[id][0].toLowerCase(), Number(id)]));
}

// Je druh v seznamu už vidět, nebo ho uživatel doplnil? Poddruh se bere jako jeho druh.
export function isListed(taxonId, items, checklist, taxonomy) {
  const speciesOf = (id) => taxonomy.species[taxonomy.a2e[id]];
  const code = speciesOf(taxonId);
  return visibleSpecies(checklist.obs, taxonomy).has(code) || items.some((it) => it.taxonId === taxonId || speciesOf(it.taxonId) === code);
}

/**
 * Typ seznamu v AVIFu. Kompletní je, jen když ho tak uvedl pozorovatel (`allReported`) a žádný druh nechybí.
 * @param added kolik skrytých druhů uživatel doplnil
 * @param confirmed uživatel potvrdil, že nic nechybí
 */
export const listType = ({ allReported, missing }, { added = 0, confirmed = false } = {}) =>
  allReported && (confirmed || (missing !== null && added >= missing)) ? 'complete' : 'partial';

// Část požadavku, která závisí na poloze. Bez lokality je prázdná a doplní se, až bude známá.
export const placeFields = (loc, municipalityPartId) => loc
  ? { municipalityPartId, coordinates: { latitude: loc.latitude, longitude: loc.longitude }, siteName: loc.name?.slice(0, 255) || undefined }
  : {};

/**
 * eBird checklist → tělo požadavku POST /list v AVIFu.
 * @param checklist odpověď /product/checklist/view/{subId}
 * @param loc lokalita {name, latitude, longitude, numSpecies}; `numSpecies` jen z denního přehledu. Bez lokality (null)
 *   vznikne jen náhled k doplnění přes placeFields, odeslat nejde
 * @param municipalityPartId z reversegeocode
 * @param taxonomy data/taxonomy.json
 * @returns {{payload, presentOnly: number[], unmatched: string[], skippedCount: number, allReported: boolean, missing: number|null}}
 * `allReported` = nahlášené všechny druhy, žádný nespárovaný a nejde o příležitostné pozorování; `missing` viz missingSpecies
 */
export function checklistToAvif(checklist, loc, municipalityPartId, taxonomy, version = '') {
  const [date, time] = checklist.obsDt.split(' ');
  const hasTime = checklist.obsTimeValid !== false && /^\d\d:\d\d$/.test(time || '');
  const timeStart = hasTime ? time : null;
  const timeEnd = hasTime && checklist.durationHrs ? addMinutes(time, checklist.durationHrs * 60) : null;

  const items = [];
  const presentOnly = []; // indexy položek, které měly v eBirdu „X“, jen pro nápovědu v náhledu
  const unmatched = [];
  let skippedCount = 0;
  for (const o of checklist.obs || []) {
    const taxonId = taxonomy.e2a[o.speciesCode];
    if (!taxonId) {
      unmatched.push(o.speciesCode);
      skippedCount++;
      continue;
    }
    const item = { taxonId };
    const count = convertCount(o.howManyStr);
    if (count) item.count = count;
    if (isPresentOnly(o.howManyStr)) presentOnly.push(items.length);
    items.push(item);
  }

  const allReported = Boolean(checklist.allObsReported) && checklist.protocolId !== INCIDENTAL && unmatched.length === 0;
  const missing = missingSpecies(checklist, taxonomy, loc?.numSpecies);
  const distanceKm = checklist.effortDistanceKm;
  const payload = {
    type: listType({ allReported, missing }),
    observationMode: checklist.protocolId === STATIONARY ? 'point' : 'area',
    date,
    ...(timeStart && { timeStart }),
    ...(timeEnd && { timeEnd }),
    ...placeFields(loc, municipalityPartId),
    ...(checklist.numObservers && { observersNumber: checklist.numObservers }),
    ...(distanceKm && { distanceCovered: Math.round(distanceKm * 1000) }),
    note: `Převedeno z eBirdu: ${checklistUrl(checklist.subId)}`,
    items,
    source: SOURCE,
    sourceVersion: version,
  };
  return { payload, presentOnly, unmatched, skippedCount, allReported, missing };
}

// ---------- ochrana proti duplicitám ----------

// Seznamy z AVIFu → { subId: publicId } podle poznámky „Převedeno z eBirdu: …“ (uživatel ji mohl doplnit).
// Seznamy chodí od nejnovějšího, při více shodách platí první.
export function transferredFromLists(lists) {
  const pairs = {};
  for (const l of lists) {
    for (const [, subId] of (l.note || '').matchAll(/Převedeno z eBirdu:\s*https:\/\/ebird\.org\/checklist\/(S\d+)/g)) pairs[subId] ??= l.publicId;
  }
  return pairs;
}

// Kolik posledních dní v AVIFu prohledat, aby hledání pokrylo všechna data checklistů („2026-10-18 09:35“).
// Dva dny navíc jsou rezerva na časová pásma. `complete` = false, když jsou checklisty starší, než AVIF umí hledat.
export const MAX_SEARCH_DAYS = 9999; // maximum `dateNDays` podle dokumentace API v3
export function daysToCover(dates, today = new Date()) {
  const oldest = Math.min(...dates.map((d) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`)));
  const days = Math.max(1, Math.ceil((today.getTime() - oldest) / 86400000) + 2);
  return { days: Math.min(days, MAX_SEARCH_DAYS), complete: days <= MAX_SEARCH_DAYS };
}

// ---------- AVIF → eBird (CSV ve formátu eBird Record Format) ----------

// Kraje ČR: název z reversegeocode → kód státu/provincie v eBirdu
export const REGION_CODES = {
  'Hlavní město Praha': 'PR', 'Středočeský kraj': 'ST', 'Jihočeský kraj': 'JC', 'Plzeňský kraj': 'PL',
  'Karlovarský kraj': 'KA', 'Ústecký kraj': 'US', 'Liberecký kraj': 'LI', 'Královéhradecký kraj': 'KR',
  'Pardubický kraj': 'PA', 'Kraj Vysočina': 'VY', 'Jihomoravský kraj': 'JM', 'Olomoucký kraj': 'OL',
  'Zlínský kraj': 'ZL', 'Moravskoslezský kraj': 'MO',
};

function regionCode(name) {
  if (!name) return '';
  return REGION_CODES[name.replace(/ \(kraj\)$/, '')] || '';
}

function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function minutesBetween(a, b) {
  if (!a || !b) return '';
  const [h1, m1] = a.split(':').map(Number);
  const [h2, m2] = b.split(':').map(Number);
  const d = h2 * 60 + m2 - (h1 * 60 + m1);
  return d > 0 ? d : '';
}

// AVIF count → eBird Number. Jen přesné číslo, jinak „X“ (přítomen).
// Prázdný počet i „min 1“ (zápis eBirdího „X“ do verze 1.1.0) se vracejí jako „X“.
function ebirdNumber(count) {
  const s = String(count ?? '').trim();
  if (/^\d+$/.test(s)) return s;
  if (/^min\.?\s?1$/.test(s)) return 'X';
  const m = s.match(/^(?:cca|min\.?|>)\s?(\d+)$/);
  return m ? m[1] : 'X';
}

/**
 * Seznam z AVIFu → řádky CSV pro import do eBirdu (19 sloupců, bez hlavičky).
 * @param list odpověď GET /list/{publicId} (data)
 * @param regionName název kraje z reversegeocode
 * @returns {{rows: string[][], unmatched: number[]}}
 */
export function avifListToEbirdRows(list, regionName, taxonomy) {
  const d = new Date(list.date);
  const date = `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}/${d.getUTCFullYear()}`;
  const coords = list.location?.coordinates || {};
  const protocol = list.observationMode === 'point' ? 'Stationary' : list.distanceCovered ? 'Traveling' : 'Stationary';
  const hasEffort = Boolean(list.timeStart && list.timeEnd);
  const complete = list.type === 'complete' && hasEffort ? 'Y' : 'N';
  const miles = list.distanceCovered ? (list.distanceCovered / 1609.344).toFixed(2) : '';
  const comments = [list.note, `Převedeno z AVIFu: https://avif.birds.cz/list/${list.publicId}`].filter(Boolean).join(' | ');

  const rows = [];
  const unmatched = [];
  for (const it of list.items || []) {
    const code = taxonomy.a2e[it.taxonId];
    if (!code) {
      unmatched.push(it.taxonId);
      continue;
    }
    const [comName, sciName] = taxonomy.ebird[code];
    const [genus, ...rest] = sciName.split(' ');
    rows.push([
      comName, genus, rest.join(' '), ebirdNumber(it.count), it.note || '',
      list.siteName || `AVIF ${list.publicId}`, coords.latitude ?? '', coords.longitude ?? '',
      date, list.timeStart || '', regionCode(regionName), 'CZ',
      hasEffort ? protocol : 'Incidental', list.observersNumber || 1,
      hasEffort ? minutesBetween(list.timeStart, list.timeEnd) : '', complete,
      hasEffort && protocol === 'Traveling' ? miles : '', '', comments,
    ]);
  }
  return { rows, unmatched };
}

export const rowsToCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
