// Text hlášení problému. Čisté funkce bez sítě a bez přístupu k nastavení, testované v test/report.test.js.
// Nic se neposílá samo: uživatel text odešle ze své pošty.

export const REPORT_EMAIL = 'prelet@janvalach.cz';
const MAILTO_LIMIT = 1900;
const SHORTENED = '(zkráceno)';
const HIDDEN = '[skryto]';

// Skryje v textu uložené klíče, tokeny a heslo. Hodnoty kratší než 4 znaky nechává, rozbily by běžná slova.
export function redact(text, secrets) {
  return [...new Set(secrets)]
    .filter((s) => typeof s === 'string' && s.length >= 4)
    .sort((a, b) => b.length - a.length)
    .reduce((out, s) => out.replaceAll(s, HIDDEN), String(text ?? ''));
}

// Chyby, se kterými si uživatel poradí sám, tlačítko „Nahlásit problém“ nemají
export const isReportable = (e) => !e.expected && ![401, 403, 429].includes(e.status);

// „Chrome 143, macOS“ z navigator.userAgentData, záložně z userAgent
export function browserLabel({ userAgentData, userAgent = '' } = {}) {
  const known = { 'Microsoft Edge': 'Edge', 'Google Chrome': 'Chrome', Brave: 'Brave', Opera: 'Opera', Vivaldi: 'Vivaldi', Chromium: 'Chromium' };
  const brand = Object.keys(known).map((k) => userAgentData?.brands?.find((b) => b.brand === k)).find(Boolean);
  if (brand) return `${known[brand.brand]} ${brand.version}${userAgentData.platform ? `, ${userAgentData.platform}` : ''}`;
  const edge = userAgent.match(/Edg\/(\d+)/);
  const chrome = userAgent.match(/Chrome\/(\d+)/);
  const system = /Windows/.test(userAgent) ? 'Windows' : /Mac OS X/.test(userAgent) ? 'macOS' : /Linux/.test(userAgent) ? 'Linux' : '';
  const name = edge ? `Edge ${edge[1]}` : chrome ? `Chrome ${chrome[1]}` : 'neznámý';
  return system ? `${name}, ${system}` : name;
}

// Řádky „K hlášení se přiloží“. Chyba a checklist jen tehdy, když jsou známé.
export function reportDetails({ version, browser, tab, error, checklist }) {
  return [
    ['Verze', `Přelet ${version}`],
    ['Prohlížeč', browser],
    ['Záložka', tab],
    ['Chyba', error],
    ['Checklist', checklist],
  ].filter(([, value]) => value);
}

/**
 * Hlášení z povolených položek { version, browser, tab, error, checklist } a textu uživatele.
 * @returns {{subject: string, body: string, full: string, mailto: string}} `full` je celý text ke zkopírování,
 * v `mailto` se text uživatele případně zkrátí, technické údaje nikdy.
 */
export function buildReport({ version, browser, tab, error, checklist }, userText = '') {
  const subject = `Přelet ${version}: hlášení problému`;
  const details = reportDetails({ version, browser, tab, error, checklist }).map(([k, v]) => `${k}: ${v}`).join('\n');
  const text = userText.trim().toWellFormed();
  const bodyWith = (t) => `Co se stalo:\n${t}\n\n---\n${details}\n`.toWellFormed();
  const link = (t) =>
    `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyWith(t).replace(/\r?\n/g, '\r\n'))}`;

  let mailto = link(text);
  if (mailto.length > MAILTO_LIMIT) {
    // Nejdelší začátek textu, se kterým se odkaz ještě vejde (po celých znacích, ne po půlkách emoji)
    const chars = [...text];
    const shortened = (n) => link(`${chars.slice(0, n).join('').trimEnd()} ${SHORTENED}`.trim());
    let fits = 0;
    let over = chars.length;
    while (over - fits > 1) {
      const mid = (fits + over) >> 1;
      if (shortened(mid).length <= MAILTO_LIMIT) fits = mid;
      else over = mid;
    }
    mailto = shortened(fits);
  }
  const body = bodyWith(text);
  return { subject, body, full: `Předmět: ${subject}\n\n${body}`, mailto };
}
