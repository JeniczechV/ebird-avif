# Zásady ochrany soukromí

Přelet je neoficiální nástroj pro přenos pozorování ptáků mezi eBirdem a AVIFem. Nemá vlastní server. S údaji pracuje až poté, co s tím v rozšíření vyslovíš souhlas.

## Co se ukládá v tvém prohlížeči

- eBird API klíč a jméno v eBirdu,
- přihlašovací token k AVIFu a jméno přihlášeného účtu,
- seznam přenesených a exportovaných checklistů,
- datum udělení souhlasu.

Heslo k birds.cz se použije jen k přihlášení a neukládá se.

## Kam se údaje posílají

- `api.ebird.org`: API klíč a dotazy na checklisty.
- `login.birds.cz`: uživatelské jméno a heslo při přihlášení, potom přihlašovací token.
- `avif.birds.cz`: přihlašovací token a seznamy, které se rozhodneš přenést, včetně lokality, souřadnic, data a druhů.
- `projekty.birds.cz`: souřadnice lokality, podle kterých se určí obec.

Přenos je vždy šifrovaný (HTTPS). Údaje se používají jen k přenosu pozorování. Neprodávají se, neslouží k reklamě a nikdo další je nedostane.

## Co vidí autor

Autor k tvým údajům nemá přístup. Výjimkou je hlášení problému, které mu sám pošleš e-mailem. Obsahuje tvůj popis, verzi rozšíření, prohlížeč a systém, otevřenou záložku a případně chybovou hlášku a číslo checklistu. Text před odesláním vidíš a můžeš ho upravit. API klíč, heslo ani přihlašovací token se do něj nevkládají. Autor hlášení použije jen k vyřešení problému.

## Jak údaje smazat

- **Odvolat souhlas** v záložce Propojení účtů tě odhlásí a smaže API klíč i jméno. Seznam přenesených checklistů zůstane, aby se nic neposlalo dvakrát.
- **Odinstalování rozšíření** smaže všechno, co je uložené v prohlížeči.
- Seznamy odeslané do AVIFu smažeš přímo v AVIFu.

## Kontakt

Jan Valach, prelet@janvalach.cz
