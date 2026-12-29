// Úložiště rozšíření (chrome.storage.local). Jen v prohlížeči uživatele.

const area = () => chrome.storage.local;

// Zápisy nastavení z víc otevřených karet jdou po jednom (Web Locks sdílí celé rozšíření),
// aby si karty navzájem nepřepsaly čerstvě uložené přihlášení.
const exclusive = (fn) => (globalThis.navigator?.locks ? navigator.locks.request('ebird-avif-settings', fn) : fn());

export const getSettings = async () => (await area().get('settings')).settings || {};
export const saveSettings = (patch) => exclusive(async () => area().set({ settings: { ...(await getSettings()), ...patch } }));

// Přihlášení k AVIFu má svou verzi (`avifSession`), novou při každém přihlášení a prázdnou po odhlášení.
// Karta smí jednat a ukládat obnovené tokeny jen pod verzí, se kterou začala.
export const newAvifSession = () => crypto.randomUUID();
export const isAvifSession = async (session) => Boolean(session) && (await getSettings()).avifSession === session;
export const saveAvifTokens = (session, avifTokens) =>
  exclusive(async () => {
    const s = await getSettings();
    if (!session || s.avifSession !== session) return false;
    await area().set({ settings: { ...s, avifTokens } });
    return true;
  });

// Přenesené checklisty: eBird subId → AVIF publicId (ochrana proti duplicitám)
export const getTransferred = async () => (await area().get('transferred')).transferred || {};
const updateTransferred = (change) => exclusive(async () => {
  const t = await getTransferred();
  change(t);
  await area().set({ transferred: t });
});
export const markTransferred = (subId, publicId) => updateTransferred((t) => (t[subId] = { publicId, at: new Date().toISOString() }));

// Doplnění z AVIFu ({ subId: publicId }), existující záznamy zůstávají beze změny
export const addTransferred = (pairs) => updateTransferred((t) => {
  for (const [subId, publicId] of Object.entries(pairs)) t[subId] ??= { publicId, at: new Date().toISOString() };
});

// Zrušení označení (seznam byl v AVIFu smazán a má jít poslat znovu)
export const unmarkTransferred = (subId) => updateTransferred((t) => delete t[subId]);

// Seznamy z AVIFu už vyexportované do CSV pro eBird
export const getExported = async () => (await area().get('exported')).exported || {};
export async function markExported(publicIds) {
  const e = await getExported();
  for (const id of publicIds) e[id] = new Date().toISOString();
  await area().set({ exported: e });
}
