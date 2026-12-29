import { createEbird, NoLocationError } from './lib/ebird.js';
import { login, createAvif, reverseGeocode } from './lib/avif.js';
import { checklistToAvif, placeFields, parseCoordinates, missingSpecies, avifListToEbirdRows, rowsToCsv, parseChecklistIds, checklistUrl, isValidAvifCount, transferredFromLists, daysToCover, addableSpecies, isListed, listType } from './lib/convert.js';
import {
  getSettings, saveSettings, saveAccount, newAvifSession, isAvifSession, saveAvifTokens, hasConsent, requireConsent, giveConsent, revokeConsent, ConsentError,
  getTransferred, markTransferred, addTransferred, unmarkTransferred, getExported, markExported,
} from './lib/storage.js';
import { buildReport, reportDetails, redact, isReportable, browserLabel } from './lib/report.js';
import { plural, countLists, countChecklists, countSpecies } from './lib/text.js';

const $ = (sel) => document.querySelector(sel);
const VERSION = chrome.runtime.getManifest().version;
const avifListUrl = (id) => `https://avif.birds.cz/list/${id}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtDate = (iso) => new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' });

let taxonomy;
let addable; // české jméno druhu malými písmeny → taxonId, pro doplnění skrytých druhů
let settings = {};

// Chyba, se kterou si uživatel poradí sám (nenabízí se k nahlášení)
const expected = (message) => Object.assign(new Error(message), { expected: true });

// `report` = { error, checklist } přidá za text tlačítko „Nahlásit problém“
function setStatus(el, text, kind = '', report = null) {
  el.replaceChildren(text);
  el.className = `status ${kind}`;
  if (!report) return;
  const btn = Object.assign(document.createElement('button'), { className: 'report', textContent: 'Nahlásit problém' });
  btn.addEventListener('click', () => openReport(btn, report));
  el.append(btn);
}

// Údaje, které se v chybové hlášce nesmí objevit: uložené i právě zadané
const hideSecrets = (text) =>
  redact(text, [settings.ebirdKey, settings.avifTokens?.access_token, settings.avifTokens?.refresh_token, $('#ebird-key').value.trim(), $('#avif-password').value]);

// Zobrazí chybu, u nečekané nabídne nahlášení
function showError(el, e, text = e.message) {
  setStatus(el, hideSecrets(text), 'error', isReportable(e) ? { error: hideSecrets(e.message) } : null);
}

// ---------- záložky ----------

const TABS = Object.fromEntries([...document.querySelectorAll('.tab')].map((b) => [b.dataset.tab, b]));
let currentTab;

function showTab(name) {
  currentTab = TABS[name] ? name : 'settings';
  for (const [id, b] of Object.entries(TABS)) {
    $(`#${id}`).hidden = id !== currentTab;
    b.classList.toggle('active', id === currentTab);
    if (id === currentTab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  location.hash = currentTab;
}
for (const [name, b] of Object.entries(TABS)) b.addEventListener('click', () => showTab(name));
for (const b of document.querySelectorAll('.open-settings')) {
  b.addEventListener('click', () => {
    showTab('settings');
    $('#consent-give').focus();
  });
}

// ---------- souhlas se zpracováním údajů ----------

// Bez souhlasu jsou účty zamčené a ostatní záložky ukazují jen odkaz na něj.
// Požadavky navíc hlídají samotní klienti (`consentFetch`).
function renderConsent() {
  const ok = hasConsent(settings);
  $('#consent').hidden = ok;
  $('#consent-given').hidden = !ok;
  for (const f of document.querySelectorAll('fieldset.account')) f.disabled = !ok;
  for (const el of document.querySelectorAll('.locked')) el.hidden = ok;
  for (const el of document.querySelectorAll('.unlocked')) el.hidden = !ok;
}

$('#consent-give').addEventListener('click', async () => {
  await giveConsent();
  settings = await getSettings();
  renderAccounts();
  $('#consent-revoke').focus();
});

$('#consent-revoke').addEventListener('click', async () => {
  if (!confirm('Odvolat souhlas? Odhlásíš se z AVIFu a smaže se API klíč i jméno v eBirdu. Seznam přenesených checklistů zůstane, aby se nic neposlalo dvakrát.')) return;
  await revokeConsent();
  settings = await getSettings();
  renderAccounts();
  $('#consent-give').focus();
});

// ---------- účty ----------

const ebirdClient = () => {
  if (!settings.ebirdKey) throw expected('Nejdřív vlož eBird API klíč v záložce Propojení účtů.');
  return createEbird(settings.ebirdKey);
};

const STALE_SESSION = 'Přihlášení k AVIFu se mezitím změnilo v jiné kartě. Zkontroluj účet v záložce Propojení účtů a akci zopakuj.';

// Klient je svázaný s verzí přihlášení, pod kterou vznikl. Po odhlášení nebo přihlášení
// jiného účtu (i v jiné kartě) už nic neodešle a neuloží tokeny předchozího účtu.
const avifClient = () => {
  if (!settings.avifTokens || !settings.avifSession) throw expected('Nejdřív se přihlas k AVIFu v záložce Propojení účtů.');
  const session = settings.avifSession;
  const check = async () => {
    await requireConsent(); // odvolání souhlasu maže i přihlášení, ať je hláška přesná
    if (!(await isAvifSession(session))) throw expected(STALE_SESSION);
  };
  return createAvif(settings.avifTokens, async (avifTokens) => {
    if (!(await saveAvifTokens(session, avifTokens))) throw expected(STALE_SESSION);
    if (settings.avifSession === session) settings.avifTokens = avifTokens;
  }, undefined, { check });
};

$('#ebird-save').addEventListener('click', async () => {
  const status = $('#ebird-status');
  const ebirdKey = $('#ebird-key').value.trim();
  const ebirdName = $('#ebird-name').value.trim();
  if (!ebirdKey || !ebirdName) return setStatus(status, 'Vyplň klíč i jméno.', 'error');
  setStatus(status, 'Ověřuji…');
  try {
    await createEbird(ebirdKey).check();
    await saveAccount({ ebirdKey, ebirdName });
    Object.assign(settings, { ebirdKey, ebirdName });
    setStatus(status, 'Uloženo, klíč funguje.', 'ok');
  } catch (e) {
    showError(status, e);
  }
});

function renderAvifAccount() {
  const logged = Boolean(settings.avifTokens);
  $('#avif-logged').hidden = !logged;
  $('#avif-login').hidden = logged;
  $('#avif-user').textContent = settings.avifName || '';
}

function renderAccounts() {
  $('#ebird-key').value = settings.ebirdKey || '';
  $('#ebird-name').value = settings.ebirdName || '';
  if (!hasConsent(settings)) {
    $('#avif-username').value = '';
    $('#avif-password').value = '';
    for (const id of ['#ebird-status', '#avif-status']) setStatus($(id), '');
  }
  renderAvifAccount();
  renderConsent();
}

$('#avif-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const status = $('#avif-status');
  setStatus(status, 'Přihlašuji…');
  try {
    if (!$('#avif-username').value.trim() || !$('#avif-password').value) throw expected('Vyplň uživatelské jméno i heslo.');
    const t = await login($('#avif-username').value.trim(), $('#avif-password').value);
    let avifTokens = { access_token: t.access_token, refresh_token: t.refresh_token };
    const me = await createAvif(avifTokens, (fresh) => (avifTokens = fresh)).identity();
    // Tokeny, jméno a nová verze přihlášení se ukládají naráz, ať patří ke stejnému účtu
    const account = { avifTokens, avifName: me.name || me.username, avifSession: newAvifSession() };
    await saveAccount(account);
    Object.assign(settings, account);
    $('#avif-password').value = '';
    setStatus(status, 'Přihlášeno.', 'ok');
    renderAvifAccount();
  } catch (e) {
    showError(status, e);
  }
});

$('#avif-logout').addEventListener('click', async () => {
  await saveSettings({ avifTokens: null, avifName: null, avifSession: null });
  Object.assign(settings, { avifTokens: null, avifName: null, avifSession: null });
  setStatus($('#avif-status'), '');
  renderAvifAccount();
});

// Změny účtů a souhlasu z jiných karet se hned projeví i tady. Rozepsaná pole eBirdu se přepíšou,
// jen když se změnily jejich uložené hodnoty (ne třeba při obnově tokenu).
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes.settings) return;
  const before = settings;
  settings = changes.settings.newValue || {};
  if (['ebirdKey', 'ebirdName'].some((k) => before[k] !== settings[k]) || hasConsent(before) !== hasConsent(settings)) renderAccounts();
  else renderAvifAccount();
});

// ---------- eBird → AVIF ----------

// Připravené checklisty: subId → { checklist, loc, unit, conversion, error, reportable, byName, author, selected, open, all, invalid }
// `byName` = nalezeno jen podle zobrazovaného jména v eBirdu, autora nelze ověřit, proto není předvybrané.
// `open` = karta ukazuje druhy, `all` = všechny, ne jen prvních SPECIES_PREVIEW,
// `invalid` = položka seznamu → neplatný zápis počtu, který zatím není v `conversion`.
// `added` = položky, které uživatel doplnil místo skrytých druhů, `confirmed` = potvrdil, že nic nechybí,
// `draft` = rozepsaná pole karty podle jména, `addError` = proč druh nejde přidat,
// `noLocation` = eBird nedal polohu, `placeError` = proč se ji nepovedlo doplnit. Do úložiště se nic z toho neukládá.
let prepared = new Map();
let transferred = {}; // kopie z úložiště pro vykreslení, čte se znovu před každým odesláním
let busy = false;
const SPECIES_PREVIEW = 9;

// Bez polohy jde seznam upravovat a doplňovat, ale ne vybrat a odeslat
const isEditable = (subId) => {
  const p = prepared.get(subId);
  return Boolean(p.conversion && !p.error && !transferred[subId]);
};
const isSendable = (subId) => {
  const p = prepared.get(subId);
  return isEditable(subId) && Boolean(p.unit);
};
// Kolik druhů eBird skryl a uživatel je zatím nedoplnil; null = nejde ověřit
const stillMissing = (p) => (p.confirmed ? 0 : p.conversion.missing === null ? null : Math.max(0, p.conversion.missing - p.added.length));
function updateType(p) {
  p.conversion.payload.type = listType(p.conversion, { added: p.added.length, confirmed: p.confirmed });
}

const selectedIds = () => [...prepared.keys()].filter((subId) => prepared.get(subId).selected && isSendable(subId));

// Během hledání a odesílání nejde spustit další. Fokus se pak vrátí na tlačítko, které akci spustilo.
async function whileBusy(btn, fn) {
  if (busy) return;
  busy = true;
  const buttons = [$('#find'), $('#load-ids'), $('#send')];
  for (const b of buttons) b.disabled = true;
  try {
    await fn();
  } finally {
    busy = false;
    for (const b of buttons) b.disabled = false;
    renderSendBar();
    if (document.activeElement === document.body && !btn.disabled) btn.focus({ preventScroll: true });
  }
}

// Doplňuje `p` postupně, aby u chyby zůstalo vidět, co se zjistit podařilo
async function prepare(p, ebird, subId) {
  p.checklist = await ebird.checklist(subId);
  try {
    p.loc ||= await ebird.location(p.checklist);
  } catch (e) {
    if (!(e instanceof NoLocationError)) throw e;
    p.noLocation = true;
    p.conversion = checklistToAvif(p.checklist, null, null, taxonomy, VERSION);
    return;
  }
  p.unit = await findUnit(p.loc);
  p.conversion = checklistToAvif(p.checklist, p.loc, p.unit.municipalityPart.id, taxonomy, VERSION);
}

// Obec podle souřadnic, mimo Česko chyba
async function findUnit(loc) {
  if (loc.countryCode && loc.countryCode !== 'CZ') throw expected('Mimo Česko, AVIF bere jen pozorování z ČR.');
  const unit = await reverseGeocode(loc.latitude, loc.longitude);
  if (!unit) throw expected('Souřadnice neodpovídají žádné obci v ČR.');
  return unit;
}

// Poloha k checklistu, který ji neměl. Úpravy počtů i doplněné druhy v náhledu zůstanou.
async function setPlace(p, loc) {
  const unit = await findUnit(loc);
  Object.assign(p, { loc, unit, noLocation: false });
  Object.assign(p.conversion.payload, placeFields(loc, unit.municipalityPart.id));
  p.conversion.missing = missingSpecies(p.checklist, taxonomy, loc.numSpecies);
  updateType(p);
}

// „Zkusit znovu“: checklist i polohu načte mimo mezipaměť
async function retryPlace(p, subId) {
  const ebird = ebirdClient();
  const checklist = await ebird.checklist(subId, { fresh: true });
  if (JSON.stringify(checklist) !== JSON.stringify(p.checklist)) {
    // Checklist se v eBirdu mezitím změnil: náhled vznikne znovu, doplněné druhy, které v něm pořád chybí, zůstanou
    p.checklist = checklist;
    p.author = checklist.userDisplayName || p.author;
    p.conversion = checklistToAvif(checklist, null, null, taxonomy, VERSION);
    p.confirmed = false;
    const { items } = p.conversion.payload;
    const kept = p.added.filter((it) => !isListed(it.taxonId, items, checklist, taxonomy));
    p.invalid = new Map([...p.invalid].filter(([it]) => kept.includes(it)));
    p.added = kept;
    items.push(...kept);
    updateType(p);
  }
  await setPlace(p, await ebird.location(checklist, { fresh: true }));
}

// Doplní do `transferred` checklisty, které už v AVIFu jsou, a vrátí jejich { subId: publicId }
async function syncTransferred(avif, checklists) {
  const found = transferredFromLists(await avif.allMyLists(daysToCover(checklists.map((c) => c.obsDt)).days));
  await requireConsent();
  await addTransferred(found);
  return found;
}

function clearChecklists() {
  prepared = new Map();
  $('#checklists').innerHTML = '';
  $('#send-bar').hidden = true;
}

async function loadChecklists(entries) {
  const status = $('#to-avif-status');
  const ebird = ebirdClient();
  clearChecklists();
  let i = 0;
  for (const { subId, loc, byName = false, author } of entries) {
    setStatus(status, `Načítám checklist ${++i} z ${entries.length}…`);
    const p = { loc, byName, selected: !byName, invalid: new Map(), added: [], confirmed: false, draft: {} };
    try {
      await prepare(p, ebird, subId);
    } catch (e) {
      if (e instanceof ConsentError) throw e;
      p.error = hideSecrets(e.message);
      p.reportable = isReportable(e);
    }
    p.author = p.checklist?.userDisplayName || author;
    p.open = i === 1 || Boolean(p.conversion && (p.conversion.presentOnly.length || stillMissing(p) !== 0 || p.noLocation));
    prepared.set(subId, p);
  }
  // Co už v AVIFu je, se pozná i po přeinstalaci nebo na jiném počítači. Před odesláním se to ověří znovu.
  let unverified = '';
  const checklists = [...prepared.values()].filter((p) => p.conversion).map((p) => p.checklist);
  if (settings.avifTokens && checklists.length) {
    setStatus(status, 'Ověřuji, které seznamy už v AVIFu jsou…');
    try {
      await syncTransferred(avifClient(), checklists);
    } catch (e) {
      if (e instanceof ConsentError) throw e;
      unverified = ' Nepodařilo se ověřit, které už v AVIFu jsou. Zkusí se to znovu před odesláním.';
    }
  }
  await renderChecklists();
  if (!entries.length) return setStatus(status, 'Žádné checklisty nenalezeny. Nový checklist se tu může objevit až později. Zkus vložit odkaz.', 'warn');
  setStatus(status, `Hotovo, ${countChecklists(entries.length)}.${unverified}`, unverified ? 'warn' : 'ok');
}

const BY_NAME_HINT = `<p class="notice">Checklisty nalezené podle jména nejsou předem vybrané. eBird jméno autora neověřuje
  a stejné jméno může mít víc lidí. Zaškrtni jen ty, u kterých jsi autor(ka) ty. Spolehlivější je vložit odkazy
  na vlastní checklisty přes <strong>Vložit odkazy</strong>.</p>`;

const COUNT_HELP = 'Např. 35, min 300, max 20, cca 250, 120-150. Prázdné pole = bez počtu.';
const shortTime = (t) => t.replace(/^0/, '');

// Doplněné druhy jsou v náhledu první, ať jsou vidět i u dlouhého seznamu
const shownItems = (p) => [...p.added, ...p.conversion.payload.items.filter((it) => !p.added.includes(it))];

const draftValue = (p, name) => esc(p.draft[name] || '');

// Upozornění na druhy, které eBird skryl, s formulářem k doplnění
function missingHtml(subId, p) {
  const n = stillMissing(p);
  if (n === 0) return '';
  const text = n === null
    ? 'Nejde ověřit, jestli eBird některé druhy neskryl. Porovnej seznam s checklistem v eBirdu.'
    : `<strong>${p.added.length ? `Ještě chybí ${countSpecies(n)}.` : `eBird skryl ${countSpecies(n)}.`}</strong>
      Citlivé druhy eBird jiným aplikacím nevydá. Doplň ${n === 1 ? 'ho' : 'je'}, jinak se seznam uloží jako částečný.`;
  const errorId = `add-error-${esc(subId)}`;
  const invalid = (field) => (p.addError?.field === field ? `class="invalid" aria-invalid="true" aria-describedby="${errorId}"` : '');
  return `<div class="notice">
    <p>${text}</p>
    <form class="inline-form add-species" novalidate>
      <label class="wide">Doplnit druh<input name="species" list="species-names" autocomplete="off" placeholder="začni psát české jméno" value="${draftValue(p, 'species')}" ${invalid('species')}></label>
      <label>Počet<input name="count" autocomplete="off" placeholder="–" title="${COUNT_HELP}" value="${draftValue(p, 'count')}" ${invalid('count')}></label>
      <button>Přidat</button>
    </form>
    ${p.addError ? `<p class="failure" id="${errorId}" role="alert">${esc(p.addError.text)}</p>` : ''}
    <button class="link nothing-missing">Nic nechybí</button>
  </div>`;
}

// Checklist, ke kterému eBird nedal polohu: ruční souřadnice, nebo nový pokus
function placeHtml(subId, p) {
  if (!p.noLocation || !isEditable(subId)) return '';
  const errorId = `place-error-${esc(subId)}`;
  const invalid = p.placeError?.field ? `class="invalid" aria-invalid="true" aria-describedby="${errorId}"` : '';
  return `<div class="notice">
    <p>${esc(new NoLocationError().message)}</p>
    <form class="inline-form place" novalidate>
      <label class="wide">Souřadnice<input name="coordinates" autocomplete="off" placeholder="48.8277, 16.9853" value="${draftValue(p, 'coordinates')}" ${invalid}></label>
      <label class="wide">Název lokality (nepovinné)<input name="siteName" autocomplete="off" maxlength="255" value="${draftValue(p, 'siteName')}"></label>
      <button>Použít</button>
      <button type="button" class="secondary retry">Zkusit znovu</button>
    </form>
    <p class="failure" id="${errorId}" role="alert">${esc(p.placeError?.text)}</p>
    ${p.placeError?.reportable ? '<button class="report">Nahlásit problém</button>' : ''}
  </div>`;
}

function speciesHtml(subId, p) {
  const { payload, presentOnly, unmatched } = p.conversion;
  const total = payload.items.length;
  if (!p.open) return `<button class="more" aria-expanded="false">Zobrazit druhy</button>`;
  const editable = isEditable(subId);
  const rows = shownItems(p).slice(0, p.all ? total : SPECIES_PREVIEW).map((it) => {
    const name = esc(taxonomy.avif[it.taxonId]?.[0]);
    if (!editable) return `<li><div><span>${name}</span><span>${esc(it.count || '')}</span></div></li>`;
    const invalid = p.invalid.has(it);
    const i = payload.items.indexOf(it);
    const remove = p.added.includes(it) ? `<button class="remove" data-i="${i}" aria-label="Odebrat: ${name}" title="Odebrat doplněný druh"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 5L19 19M19 5L5 19"/></svg></button>` : '';
    return `<li ${remove ? 'class="added"' : ''}><label><span>${name}</span><input class="count ${invalid ? 'invalid' : ''}" ${invalid ? 'aria-invalid="true"' : ''} data-i="${i}"
      value="${esc(invalid ? p.invalid.get(it) : it.count || '')}" placeholder="–" aria-label="Počet: ${name}" title="${COUNT_HELP}"></label>${remove}</li>`;
  });
  const missing = unmatched.map((code) => `<li class="unmatched"><div>${esc(code)} – nemá protějšek v AVIFu, doplň ručně</div></li>`);
  const hint = editable
    ? `<p class="hint">Počty můžeš před odesláním upravit, třeba na „min 300“, „max 20“, „cca 250“ nebo „120-150“.${presentOnly.length ? ` Druhy, které mají v eBirdu „X“, se uloží bez počtu (v tomto seznamu: ${presentOnly.length}).` : ''}</p>`
    : '';
  const rest = p.all ? 0 : Math.max(0, total - SPECIES_PREVIEW);
  const more = rest ? `Zobrazit ${plural(rest, 'další', 'další', 'dalších')} ${countSpecies(rest)}` : 'Skrýt druhy';
  return `${editable ? missingHtml(subId, p) : ''}<ul class="species">${rows.join('')}${missing.join('')}</ul>${hint}<button class="more" aria-expanded="true">${more}</button>`;
}

function cardHtml(subId) {
  const p = prepared.get(subId);
  const c = p.conversion;
  const done = transferred[subId];
  const sendable = isSendable(subId);
  const name = esc(p.loc?.name || subId);
  const time = p.checklist && /^\d\d:\d\d$/.test(p.checklist.obsDt.split(' ')[1] || '') && p.checklist.obsTimeValid !== false ? ` v ${shortTime(p.checklist.obsDt.split(' ')[1])}` : '';
  const sub = [
    p.checklist && esc(fmtDate(p.checklist.obsDt) + time),
    p.unit && esc(p.unit.municipalityPart.name),
    `<a href="${checklistUrl(subId)}" target="_blank" rel="noopener">${esc(subId)}</a>`,
  ].filter(Boolean).join(' · ');
  const author = p.author ? `<div class="sub">Autor v eBirdu: <strong>${esc(p.author)}</strong>${p.byName ? ' · <span class="by-name">nalezeno jen podle jména, ověř, že jde o tvůj checklist</span>' : ''}</div>` : '';
  let badges = '';
  if (done) badges = `<a class="badge done" href="${avifListUrl(esc(done.publicId))}" target="_blank" rel="noopener">V AVIFu</a>
    <button class="link resend" title="Použij, když jsi seznam v AVIFu smazal(a)">Přenést znovu</button>`;
  else if (c?.unmatched.length) badges = `<span class="badge warn">${countSpecies(c.unmatched.length)} ${plural(c.unmatched.length, 'nespárován', 'nespárovány', 'nespárováno')}</span>`;
  const total = c ? c.payload.items.length : 0;
  return `<article class="card" data-sub="${esc(subId)}">
    <div class="card-head">
      <input type="checkbox" class="pick" ${sendable ? (p.selected ? 'checked' : '') : 'disabled'} aria-label="Vybrat ${name}">
      <div class="meta">
        <h2>${name}</h2>
        <div class="sub">${sub}</div>
        ${author}
        ${p.error ? `<div class="failure">Nelze přenést. ${esc(p.error)}</div>` : ''}
      </div>
      ${badges ? `<div class="badges">${badges}</div>` : ''}
      ${p.error && p.reportable ? '<button class="report">Nahlásit problém</button>' : ''}
      ${c ? `<div class="total"><strong>${total}</strong><span>${plural(total, 'druh', 'druhy', 'druhů')}, ${c.payload.type === 'complete' ? 'kompletní' : 'částečný'}</span></div>` : ''}
    </div>
    ${c ? placeHtml(subId, p) + speciesHtml(subId, p) : ''}
  </article>`;
}

const cardOf = (subId) => document.querySelector(`#checklists .card[data-sub="${subId}"]`);
function renderCard(subId) {
  cardOf(subId).outerHTML = cardHtml(subId);
}

function renderSendBar() {
  const n = selectedIds().length;
  $('#send-bar').hidden = ![...prepared.values()].some((p) => p.conversion && p.unit && !p.error);
  $('#send').textContent = `Odeslat ${countLists(n)} do AVIFu`;
  $('#send').disabled = busy || !n;
}

async function renderChecklists() {
  transferred = await getTransferred();
  const byNameHint = [...prepared.values()].some((p) => p.byName) ? BY_NAME_HINT : '';
  $('#checklists').innerHTML = byNameHint + [...prepared.keys()].map(cardHtml).join('');
  renderSendBar();
}

// Výběr si pamatujeme, aby přežil překreslení (např. po „Přenést znovu“)
$('#checklists').addEventListener('change', (ev) => {
  if (!ev.target.classList.contains('pick')) return;
  prepared.get(ev.target.closest('.card').dataset.sub).selected = ev.target.checked;
  renderSendBar();
});

// Úprava počtu před odesláním (prázdné pole = bez počtu)
$('#checklists').addEventListener('input', (ev) => {
  // Rozepsaná pole formulářů si pamatujeme, aby přežila překreslení karty
  if (ev.target.form) prepared.get(ev.target.closest('.card').dataset.sub).draft[ev.target.name] = ev.target.value;
  if (!ev.target.classList.contains('count')) return;
  const input = ev.target;
  const i = Number(input.dataset.i);
  const p = prepared.get(input.closest('.card').dataset.sub);
  const item = p.conversion.payload.items[i];
  const value = input.value.trim();
  const valid = value === '' || isValidAvifCount(value);
  input.classList.toggle('invalid', !valid);
  input.setAttribute('aria-invalid', String(!valid));
  if (!valid) return p.invalid.set(item, input.value);
  p.invalid.delete(item);
  if (value) item.count = value;
  else delete item.count;
});

// Doplnění druhu, který eBird skryl
function addSpecies(subId, p) {
  const { items } = p.conversion.payload;
  const taxonId = addable.get((p.draft.species || '').trim().toLowerCase());
  const count = (p.draft.count || '').trim();
  p.addError = !taxonId ? { field: 'species', text: 'Vyber druh z nabídky českých jmen.' }
    : isListed(taxonId, items, p.checklist, taxonomy) ? { field: 'species', text: 'Tenhle druh už v seznamu je.' }
      : count && !isValidAvifCount(count) ? { field: 'count', text: 'Oprav počet. AVIF bere např. 35, min 300, cca 250, 120-150.' }
        : null;
  if (!p.addError) {
    const item = { taxonId, ...(count && { count }) };
    items.push(item);
    p.added.push(item);
    Object.assign(p.draft, { species: '', count: '' });
    updateType(p);
  }
  renderCard(subId);
  const card = cardOf(subId);
  (card.querySelector(`.add-species [name=${p.addError?.field || 'species'}]`) || [...card.querySelectorAll('.added .count')].at(-1)).focus();
}

function removeSpecies(subId, p, item) {
  const { items } = p.conversion.payload;
  items.splice(items.indexOf(item), 1);
  p.added.splice(p.added.indexOf(item), 1);
  p.invalid.delete(item);
  updateType(p);
  renderCard(subId);
  (cardOf(subId).querySelector('.add-species [name=species], .remove') || cardOf(subId).querySelector('.more')).focus();
}

// Doplní polohu z formuláře (`fn`), nebo u něj ukáže, proč to nešlo
async function updatePlace(subId, btn, fn) {
  const p = prepared.get(subId);
  await whileBusy(btn, async () => {
    for (const b of cardOf(subId).querySelectorAll('.place button')) b.disabled = true;
    p.placeError = null;
    try {
      await fn(p);
      p.selected = !p.byName;
    } catch (e) {
      p.placeError = { text: hideSecrets(e.message), reportable: isReportable(e), field: e.field };
      // Stejný text už je nad formulářem, ať je ale vidět, že pokus proběhl
      if (e instanceof NoLocationError) p.placeError.text = 'Poloha pořád chybí.';
    }
    renderCard(subId);
  });
  const card = cardOf(subId);
  if (!p.placeError) return card.querySelector('.pick').focus();
  card.querySelector(btn.classList.contains('retry') ? '.retry' : '[name=coordinates]').focus();
}

function useCoordinates(p) {
  const coords = parseCoordinates(p.draft.coordinates);
  if (!coords) throw Object.assign(expected('Zadej souřadnice ve tvaru 48.8277, 16.9853 (šířka, délka).'), { field: 'coordinates' });
  return setPlace(p, { ...coords, name: (p.draft.siteName || '').trim() });
}

$('#checklists').addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (busy) return;
  const subId = ev.target.closest('.card').dataset.sub;
  if (ev.target.classList.contains('add-species')) addSpecies(subId, prepared.get(subId));
  else updatePlace(subId, ev.submitter ?? ev.target.querySelector('button'), useCoordinates);
});

$('#checklists').addEventListener('click', async (ev) => {
  const btn = ev.target.closest('button');
  if (!btn) return;
  const subId = btn.closest('.card').dataset.sub;
  const p = prepared.get(subId);
  if (btn.classList.contains('report')) return openReport(btn, { error: p.error || p.placeError?.text, checklist: subId });
  if (btn.classList.contains('more')) {
    // sbalená → prvních SPECIES_PREVIEW druhů → všechny → sbalená
    const wasOpen = p.open;
    const hasRest = wasOpen && !p.all && p.conversion.payload.items.length > SPECIES_PREVIEW;
    p.open = !wasOpen || hasRest;
    p.all = hasRest;
    renderCard(subId);
    const next = hasRest ? cardOf(subId).querySelectorAll('.species li')[SPECIES_PREVIEW]?.querySelector('input') : null;
    return (next || cardOf(subId).querySelector('.more')).focus();
  }
  if (busy) return;
  if (btn.classList.contains('retry')) return updatePlace(subId, btn, (card) => retryPlace(card, subId));
  if (btn.classList.contains('remove')) return removeSpecies(subId, p, p.conversion.payload.items[btn.dataset.i]);
  if (btn.classList.contains('nothing-missing')) {
    if (!confirm('Opravdu v seznamu žádný druh nechybí? Porovnej ho s checklistem v eBirdu.')) return;
    p.confirmed = true;
    updateType(p);
    renderCard(subId);
    return cardOf(subId).querySelector('.count, .more').focus();
  }
  if (!btn.classList.contains('resend')) return;
  if (!confirm('Opravdu přenést znovu? Použij, jen když jsi seznam v AVIFu smazal(a).')) return;
  await unmarkTransferred(subId);
  p.selected = true;
  await renderChecklists();
  cardOf(subId).querySelector('.pick').focus();
});

$('#show-ids').addEventListener('click', () => {
  const form = $('#ids-form');
  form.hidden = !form.hidden;
  $('#show-ids').setAttribute('aria-expanded', String(!form.hidden));
  if (!form.hidden) $('#ids').focus();
});

$('#find').addEventListener('click', () => whileBusy($('#find'), async () => {
  const status = $('#to-avif-status');
  try {
    if (!settings.ebirdName) throw expected('Nejdřív vyplň své jméno v eBirdu v záložce Propojení účtů.');
    const ebird = ebirdClient();
    clearChecklists();
    setStatus(status, 'Hledám checklisty…');
    const found = await ebird.findMine(settings.ebirdName, Number($('#days').value), new Date(), (i, total, date) =>
      setStatus(status, `Hledám checklisty: den ${i} z ${total} (${fmtDate(date)})…`));
    await loadChecklists(found.map((f) => ({
      subId: f.subId,
      loc: { name: f.loc.name, latitude: f.loc.latitude, longitude: f.loc.longitude, countryCode: f.loc.countryCode, numSpecies: f.numSpecies },
      byName: f.matchedBy === 'name',
      author: f.userDisplayName,
    })));
  } catch (e) {
    showError(status, e);
  }
}));

$('#load-ids').addEventListener('click', () => whileBusy($('#load-ids'), async () => {
  const status = $('#to-avif-status');
  const ids = parseChecklistIds($('#ids').value);
  if (!ids.length) return setStatus(status, 'Nenašel jsem žádné ID checklistu (tvar S123456789).', 'error');
  try {
    await loadChecklists(ids.map((subId) => ({ subId })));
  } catch (e) {
    showError(status, e);
  }
}));

const UNVERIFIED = 'Nepodařilo se ověřit, které seznamy už v AVIFu jsou. Nic se neodeslalo, zkus to znovu.';

$('#send').addEventListener('click', async () => {
  const status = $('#to-avif-status');
  const selected = selectedIds();
  if (!selected.length) return;
  const invalid = selected.filter((subId) => prepared.get(subId).invalid.size);
  if (invalid.length) {
    // Rozbalit karty tak, aby byl každý neplatný počet vidět
    for (const subId of invalid) {
      const p = prepared.get(subId);
      p.open = true;
      p.all ||= shownItems(p).findLastIndex((it) => p.invalid.has(it)) >= SPECIES_PREVIEW;
      renderCard(subId);
    }
    setStatus(status, `Oprav počty označené červeně (${invalid.join(', ')}). AVIF bere např. 35, min 300, cca 250, 120-150.`, 'error');
    return cardOf(invalid[0]).querySelector('input.count.invalid').focus();
  }
  const checklists = selected.map((subId) => prepared.get(subId).checklist);
  const byName = selected.filter((subId) => prepared.get(subId).byName);
  const byNameWarn = byName.length
    ? `\n\n${byName.length} z nich bylo nalezeno jen podle jména v eBirdu (${byName.join(', ')}). Odesílej je, jen pokud jsou opravdu tvoje – do AVIFu se zapíšou jako tvoje pozorování.`
    : '';
  const count = (test) => selected.filter((subId) => test(stillMissing(prepared.get(subId)))).length;
  const incomplete = count((n) => n > 0);
  const unknown = count((n) => n === null);
  const missingWarn = [
    incomplete && `U ${incomplete} z vybraných seznamů stále chybí druhy, které eBird skryl.`,
    unknown && `U ${unknown} z vybraných seznamů nejde ověřit, jestli eBird některé druhy neskryl.`,
  ].filter(Boolean).map((t) => `\n\n${t} ${t.startsWith('U 1 ') ? 'Uloží se jako částečný.' : 'Uloží se jako částečné.'}`).join('');
  const tooOldWarn = daysToCover(checklists.map((c) => c.obsDt)).complete ? '' : '\n\nU checklistů starších než 27 let nejde ověřit, jestli už v AVIFu nejsou.';
  if (!confirm(`Odeslat ${countLists(selected.length)} do AVIFu? Budou veřejně viditelné podle nastavení tvého účtu.${missingWarn}${byNameWarn}${tooOldWarn}`)) return;
  await whileBusy($('#send'), () => send(status, selected, checklists));
  status.scrollIntoView({ block: 'center' }); // výsledek je nad seznamem, u dlouhého by nebyl vidět
});

async function send(status, selected, checklists) {
  let ok = 0;
  try {
    const avif = avifClient();
    setStatus(status, 'Ověřuji, které seznamy už v AVIFu jsou…');
    try {
      await syncTransferred(avif, checklists);
    } catch (e) {
      // Důvod, se kterým si uživatel poradí (třeba vypršelé přihlášení), se připíše
      return showError(status, e, isReportable(e) ? UNVERIFIED : `${UNVERIFIED} ${e.message}`);
    }
    let skipped = 0;
    for (const subId of selected) {
      if ((await getTransferred())[subId]) {
        skipped++; // pojistka proti duplicitě
        continue;
      }
      setStatus(status, `Odesílám ${ok + skipped + 1} z ${selected.length}…`);
      const list = await avif.createList(prepared.get(subId).conversion.payload);
      await markTransferred(subId, list.publicId);
      ok++;
    }
    const already = skipped ? ` V AVIFu už ${plural(skipped, 'byl', 'byly', 'bylo')} ${countLists(skipped)}, znovu se neposílá.` : '';
    const sent = ok ? `Hotovo, do AVIFu se ${plural(ok, 'odeslal', 'odeslaly', 'odeslalo')} ${countLists(ok)}.` : 'Nic nového se neodeslalo.';
    setStatus(status, sent + already, 'ok');
  } catch (e) {
    showError(status, e, ok ? `Do AVIFu se ${plural(ok, 'odeslal', 'odeslaly', 'odeslalo')} ${countLists(ok)}, pak nastala chyba: ${e.message}` : `Nic se neodeslalo: ${e.message}`);
  } finally {
    await renderChecklists();
  }
}

// ---------- AVIF → eBird ----------

let avifLists = [];
const isFromEbird = (l) => (l.note || '').includes('Převedeno z eBirdu');

async function renderAvifLists() {
  const exported = await getExported();
  $('#avif-lists').innerHTML = avifLists.map((l) => {
    const name = esc(l.siteName || 'bez názvu lokality');
    const badge = isFromEbird(l) ? 'Pochází z eBirdu' : exported[l.publicId] ? 'Už exportováno' : '';
    return `<article class="card" data-id="${esc(l.publicId)}">
      <div class="card-head">
        <input type="checkbox" ${isFromEbird(l) ? 'disabled' : l.selected ? 'checked' : ''} aria-label="Vybrat ${name}">
        <div class="meta">
          <h2>${name}</h2>
          <div class="sub">${esc(fmtDate(l.date))}${l.timeStart ? ` v ${esc(shortTime(l.timeStart))}` : ''} ·
            <a href="${avifListUrl(esc(l.publicId))}" target="_blank" rel="noopener">${esc(l.publicId)}</a></div>
        </div>
        ${badge ? `<span class="badges"><span class="badge">${badge}</span></span>` : ''}
        <div class="total"><strong>${l.speciesCount ?? '?'}</strong><span>${plural(l.speciesCount, 'druh', 'druhy', 'druhů')}</span></div>
      </div>
    </article>`;
  }).join('');
  renderExportBar();
}

function renderExportBar() {
  const n = avifLists.filter((l) => l.selected).length;
  $('#export-bar').hidden = !avifLists.length;
  $('#export').textContent = `Stáhnout ${countLists(n)} v CSV`;
  $('#export').disabled = !n;
}

$('#avif-lists').addEventListener('change', (ev) => {
  const { id } = ev.target.closest('.card').dataset;
  avifLists.find((l) => l.publicId === id).selected = ev.target.checked;
  renderExportBar();
});

$('#avif-find').addEventListener('click', async () => {
  const status = $('#to-ebird-status');
  try {
    const avif = avifClient();
    setStatus(status, 'Načítám seznamy…');
    const lists = await avif.allMyLists(Number($('#avif-days').value));
    const exported = await getExported();
    avifLists = lists.map((l) => ({ ...l, selected: !isFromEbird(l) && !exported[l.publicId] }));
    await renderAvifLists();
    setStatus(status, avifLists.length ? `Hotovo, ${countLists(avifLists.length)}.` : 'Žádné seznamy za zvolené období.', avifLists.length ? 'ok' : 'warn');
  } catch (e) {
    showError(status, e);
  }
});

$('#export').addEventListener('click', async () => {
  const status = $('#to-ebird-status');
  const selected = avifLists.filter((l) => l.selected).map((l) => l.publicId);
  if (!selected.length) return;
  try {
    const avif = avifClient();
    const rows = [];
    const unmatched = new Set();
    let i = 0;
    for (const id of selected) {
      setStatus(status, `Připravuji seznam ${++i} z ${selected.length}…`);
      const list = await avif.getList(id);
      const c = list.location?.coordinates;
      const unit = c ? await reverseGeocode(c.latitude, c.longitude) : null;
      const r = avifListToEbirdRows(list, unit?.region?.name, taxonomy);
      rows.push(...r.rows);
      r.unmatched.forEach((t) => unmatched.add(t));
    }
    const blob = new Blob([rowsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `avif-pro-ebird-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(a.href);
    await markExported(selected);
    for (const l of avifLists) if (selected.includes(l.publicId)) l.selected = false;
    await renderAvifLists();
    const warn = unmatched.size ? ` ${unmatched.size} ${plural(unmatched.size, 'taxon nemá', 'taxony nemají', 'taxonů nemá')} protějšek v eBirdu a v souboru chybí.` : '';
    setStatus(status, `Staženo ${rows.length} pozorování, ${countLists(selected.length)}. Nahraj soubor na ebird.org/import.${warn}`, warn ? 'warn' : 'ok');
  } catch (e) {
    showError(status, e);
  }
});

// ---------- hlášení problému ----------

// Nic se neposílá samo. Text skládá `buildReport` jen z povolených položek.
let report = null; // { items, opener }
let reportUsed = false; // po odeslání nebo zkopírování začne další hlášení s prázdným textem
const COPY_LABEL = $('#report-copy').textContent;

function openReport(opener, { error, checklist } = {}) {
  const items = { version: VERSION, browser: browserLabel(navigator), tab: TABS[currentTab].textContent, error, checklist };
  report = { items, opener };
  $('#report-details').innerHTML = reportDetails(items).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
  if (reportUsed) $('#report-text').value = '';
  reportUsed = false;
  $('#report-manual').hidden = true;
  updateReportLink();
  $('#report').showModal();
}

const currentReport = () => buildReport(report.items, $('#report-text').value);
function updateReportLink() {
  $('#report-mail').href = currentReport().mailto;
}

$('#report-open').addEventListener('click', () => openReport($('#report-open')));
$('#report-close').addEventListener('click', () => $('#report').close());
$('#report').addEventListener('close', () => {
  // Kartu checklistu mohlo mezitím překreslit hledání nebo odesílání
  (report.opener.isConnected ? report.opener : $('#report-open')).focus();
});
$('#report-text').addEventListener('input', updateReportLink);
$('#report-mail').addEventListener('click', () => (reportUsed = true));

let copyTimer;
$('#report-copy').addEventListener('click', async () => {
  const { full } = currentReport();
  try {
    await navigator.clipboard.writeText(full);
    reportUsed = true;
    $('#report-copy').textContent = 'Zkopírováno';
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => ($('#report-copy').textContent = COPY_LABEL), 2000);
  } catch {
    $('#report-manual').hidden = false;
    $('#report-full').value = full;
    $('#report-full').focus();
    $('#report-full').select();
  }
});

// ---------- start ----------

$('#version').textContent = `Verze ${VERSION}`;

(async () => {
  taxonomy = await fetch(chrome.runtime.getURL('data/taxonomy.json')).then((r) => r.json());
  addable = addableSpecies(taxonomy);
  $('#species-names').append(...[...addable.values()].map((id) => taxonomy.avif[id][0]).sort((a, b) => a.localeCompare(b, 'cs')).map((value) => Object.assign(document.createElement('option'), { value })));
  settings = await getSettings();
  renderAccounts();
  const ready = settings.ebirdKey && settings.avifTokens;
  showTab(hasConsent(settings) ? location.hash.slice(1) || (ready ? 'to-avif' : 'settings') : 'settings');
})();
