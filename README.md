# Přelet

Přelet je rozšíření do prohlížeče Chrome nebo Edge, které přenáší tvoje pozorování ptáků mezi [eBirdem](https://ebird.org) a českou faunistickou databází [AVIF](https://avif.birds.cz). Zadáváš do eBirdu a nechceš totéž přepisovat do AVIFu? Nebo naopak? Tohle to udělá za tebe.

- **Z eBirdu do AVIFu:** rozšíření najde tvoje checklisty z Česka, ukáže, jak budou vypadat v AVIFu, a vybrané tam jedním kliknutím založí.
- **Z AVIFu do eBirdu:** z vybraných seznamů v AVIFu připraví soubor, který nahraješ do eBirdu.

![Přenos z eBirdu do AVIFu: náhled checklistů před odesláním](docs/img/ebird-avif.png)

> **Neoficiální nástroj.** Rozšíření nevyvíjí Česká společnost ornitologická ani Cornell Lab of Ornithology. Vytvořil ho ptáčkař pro ptáčkaře.

## Obsah

1. [Co budeš potřebovat](#co-budeš-potřebovat)
2. [Instalace](#instalace)
3. [Propojení účtů](#propojení-účtů)
4. [Přenos z eBirdu do AVIFu](#přenos-z-ebirdu-do-avifu)
5. [Přenos z AVIFu do eBirdu](#přenos-z-avifu-do-ebirdu)
6. [Jak se data převádějí](#jak-se-data-převádějí)
7. [Časté otázky a potíže](#časté-otázky-a-potíže)
8. [Soukromí a bezpečnost](#soukromí-a-bezpečnost)
9. [Pro vývojáře](#pro-vývojáře)

## Co budeš potřebovat

- Počítač s prohlížečem **Google Chrome** nebo **Microsoft Edge** (Windows i Mac). Safari a Firefox zatím podporované nejsou, na mobilu rozšíření nefunguje.
- **Účet v eBirdu** a k němu osobní **API klíč**. Získáš ho zdarma za minutu, postup je níže.
- **Účet na birds.cz**, stejný, kterým se přihlašuješ do AVIFu.

## Instalace

Rozšíření zatím není v obchodě Chrome Web Store, instaluje se ručně. Zabere to dvě minuty a dělá se jen jednou.

1. Na této stránce klikni nahoře na zelené tlačítko **Code** a pak na **Download ZIP**.
2. Stažený soubor `ebird-avif-main.zip` rozbal. Na Macu stačí na něj dvakrát kliknout, ve Windows pravým tlačítkem → **Extrahovat vše**. Vznikne složka `ebird-avif-main`. Dej ji někam, kde zůstane (třeba do Dokumentů), protože prohlížeč z ní rozšíření načítá i nadále.
3. Do adresního řádku prohlížeče napiš `chrome://extensions` (v Edgi `edge://extensions`) a stiskni Enter.
4. Zapni přepínač **Režim pro vývojáře** (Chrome vpravo nahoře, Edge vlevo dole).
5. Klikni na **Načíst rozbalené** a vyber složku `ebird-avif-main`.
6. Rozšíření se objeví v seznamu. Klikni v liště prohlížeče na ikonu skládačky a u **Přelet** na špendlík, ať máš ikonu stále po ruce.

Rozšíření otevřeš kliknutím na jeho ikonu, otevře se v nové kartě.

**Aktualizace:** stáhni nový ZIP, nahraď jím obsah složky a na stránce `chrome://extensions` klikni u rozšíření na šipku **Znovu načíst**. Nastavení i seznam přenesených checklistů zůstanou zachované. Složku nepřejmenovávej ani nepřesouvej. Prohlížeč by rozšíření bral jako nové a musel(a) by ses znovu přihlásit.

Po aktualizaci na verzi 1.1.0 tě Přelet jednou požádá o souhlas se zpracováním údajů. Účty zůstanou propojené.

## Propojení účtů

Při prvním spuštění se otevře záložka **Propojení účtů**.

![Záložka Propojení účtů](docs/img/ucty.png)

### Souhlas se zpracováním údajů

Nahoře si přečti, co se s tvými údaji děje, a klikni na **Souhlasím a chci pokračovat**. Dokud souhlas nepotvrdíš, rozšíření nic neodešle ani neuloží a ostatní záložky jsou zamčené.

Souhlas můžeš kdykoli vzít zpět ve stejné záložce přes **Odvolat souhlas**. Odhlásíš se tím z AVIFu a smaže se API klíč i jméno v eBirdu. Seznam přenesených checklistů zůstane, aby se nic neposlalo dvakrát.

### eBird API klíč

API klíč je osobní kód, kterým eBird povolí rozšíření číst tvoje checklisty.

1. Přihlas se do eBirdu a otevři [ebird.org/api/keygen](https://ebird.org/api/keygen).
2. Vyplň formulář, stačí třeba takhle:
   - **Project Title:** `eBird to AVIF`
   - **Description of Use:** `Personal use: transferring my own eBird checklists to the Czech bird database AVIF (avif.birds.cz).`
   - **Project Type:** nech `General`
3. Po odeslání se klíč zobrazí na stránce. Zkopíruj ho.
4. V rozšíření ho vlož do pole **API klíč**.
5. Do pole **Jméno v eBirdu** napiš své jméno přesně tak, jak se zobrazuje u tvých checklistů (například `Jan Novák`). Podle něj rozšíření hledá checklisty, které by mohly být tvoje. eBird jména neověřuje a stejné jméno může mít víc lidí, proto si nalezené checklisty vždy zkontroluj.
6. Klikni na **Uložit a ověřit**. Když je vše v pořádku, objeví se „Uloženo, klíč funguje.“

### AVIF

1. Vyplň **uživatelské jméno** a **heslo** ke svému účtu na birds.cz.
2. Klikni na **Přihlásit**.

Heslo se nikam neukládá. Rozšíření si drží jen přihlašovací token, podobně jako když na webu zaškrtneš „zůstat přihlášen“.

Když máš rozšíření otevřené ve víc kartách, odhlášení nebo přihlášení jiného účtu se projeví ve všech. Akce rozběhnutá ve starší kartě pod předchozím účtem se zastaví a nic dalšího neodešle.

## Přenos z eBirdu do AVIFu

1. Otevři záložku **eBird → AVIF**.
2. Nejspolehlivější je vložit odkazy na vlastní checklisty přes **Vložit odkazy** a kliknout na **Načíst**. Vlož odkaz typu `https://ebird.org/checklist/S123456789`, jde jich vložit víc najednou. Takto načtené checklisty jsou předem vybrané.
   - Druhá možnost: vyber období (3 až 30 dní zpátky) a klikni na **Najít**. Rozšíření projde checklisty z Česka a vypíše ty, u kterých se jméno autora shoduje s tvým. Protože stejné jméno může mít víc lidí, takto nalezené checklisty **nejsou předem vybrané** a u každého je napsaný autor. Zaškrtni jen ty, které jsou opravdu tvoje (odkaz na checklist v eBirdu je u každého).
3. U každého checklistu uvidíš datum, lokalitu, obec, autora v eBirdu, počet druhů a jestli půjde o kompletní, nebo částečný seznam. V kartě vidíš česká jména druhů a počty, přesně jak se uloží do AVIFu. Sbalenou kartu otevřeš přes **Zobrazit druhy**, u delších seznamů klikni ještě na **Zobrazit dalších N druhů**.
   - Druhy, které máš v eBirdu jako „X“ (bez počtu), mají prázdné políčko a uloží se bez počtu.
   - Když eBird některé druhy skryl, karta na to upozorní a nabídne jejich doplnění. Víc v otázce [Přenesou se i citlivé druhy?](#časté-otázky-a-potíže)
   - Když eBird k checklistu neposkytl polohu, zadej v kartě souřadnice, nebo to zkus později přes **Zkusit znovu**. Bez polohy checklist nejde vybrat.
   - Počet můžeš v náhledu před odesláním upravit u každého druhu, třeba na `min 300`, `max 20`, `cca 250` nebo `120-150`. Když políčko vymažeš, druh se uloží bez počtu. Úprava se projeví jen v AVIFu, checklist v eBirdu se nezmění. Nepovolený zápis se označí červeně a seznam se neodešle, dokud ho neopravíš.
4. Zaškrtni checklisty, které chceš přenést. Ty, které už v AVIFu jsou, mají štítek **V AVIFu** a zaškrtnout nejdou. Pokud vybereš checklisty nalezené jen podle jména, potvrzení odeslání na to upozorní.
5. Klikni na oranžové tlačítko **Odeslat N seznamů do AVIFu** a potvrď. Přelet těsně předtím ověří, co už v AVIFu je. Když se to nepodaří, nic neodešle.

Po odeslání se u checklistu objeví štítek **V AVIFu**. Klikem na něj otevřeš nový seznam přímo v AVIFu, kde ho můžeš dál upravit, třeba doplnit hnízdní kategorii, pohlaví nebo poznámky.

**Štítky u checklistů:**

| Štítek | Co znamená |
|---|---|
| **V AVIFu** | už přeneseno, podruhé se neodešle. **Přenést znovu** použij jen tehdy, když jsi seznam v AVIFu smazal(a). Pokud tam pořád je, Přelet ho znovu neodešle. |
| **N druhů nespárováno** | některé druhy nemají v AVIFu protějšek (typicky hybridy). Zbytek se přenese jako částečný seznam, chybějící druhy doplň v AVIFu ručně. |
| **Nelze přenést** | checklist je mimo Česko, nebo se ho nepodařilo načíst. Důvod je napsaný hned vedle. |

## Přenos z AVIFu do eBirdu

eBird neumožňuje aplikacím zapisovat data přímo. Rozšíření proto připraví soubor CSV a ty ho do eBirdu nahraješ sám. Je to jeden krok navíc, ale eBird ti při nahrání ukáže kontrolu, než data uloží.

1. Otevři záložku **AVIF → eBird**.
2. Vyber období a klikni na **Načíst**. Zobrazí se tvoje seznamy z AVIFu.
   - Seznamy, které do AVIFu přišly z eBirdu, mají štítek **Pochází z eBirdu** a zpět se nenabízejí, aby v eBirdu nevznikly duplicity.
   - Už exportované seznamy mají štítek **Už exportováno** a nejsou předem zaškrtnuté.
3. Zaškrtni seznamy, které chceš přenést, a klikni na **Stáhnout N seznamů v CSV**. Soubor se uloží do Stažených souborů.
4. Klikni na **Otevřít import v eBirdu**, nebo otevři [ebird.org/import](https://ebird.org/import/upload.form?theme=ebird).
5. Jako formát zvol **eBird Record Format (Extended)**, vyber stažený soubor a nahraj ho.
6. eBird tě provede kontrolou. Hlavně u lokalit nabídne spojení s existujícím hotspotem nebo uložení jako tvoje vlastní lokalita. Pak checklisty potvrdíš.

## Jak se data převádějí

### Z eBirdu do AVIFu

| eBird | AVIF |
|---|---|
| datum a čas začátku | datum, čas od |
| délka pozorování | čas do |
| „Hlásíte všechny druhy?“ ano | kompletní seznam, jen když nechybí žádný druh |
| příležitostné pozorování, některý druh nespárován, nebo skrytý a nedoplněný | částečný seznam |
| stacionární protokol | režim „bod“, jinak „oblast“ |
| lokalita | souřadnice a název lokality, obec se určí podle souřadnic |
| ušlá vzdálenost, počet pozorovatelů | ušlá vzdálenost, počet pozorovatelů |
| počet | počet; „X“ (přítomen, bez počtu) se uloží bez počtu; v náhledu jde každý počet upravit |
| — | poznámka „Převedeno z eBirdu“ s odkazem na checklist |

Nepřenáší se: komentáře k druhům a k checklistu, fotky a zvukové nahrávky, věk a pohlaví, hnízdní kódy. eBird je aplikacím nezpřístupňuje. Doplnit je můžeš v AVIFu ručně.

### Z AVIFu do eBirdu

| AVIF | eBird |
|---|---|
| datum, čas od–do | datum, čas začátku, délka |
| kompletní seznam s vyplněným časem | „všechny druhy nahlášeny“ |
| seznam bez času | příležitostné pozorování |
| ušlá vzdálenost | protokol „Traveling“ se vzdáleností, jinak „Stationary“ |
| počet „35“, „cca 40“, „min 12“ | 35, 40, 12 |
| prázdný počet, „min 1“, rozpětí nebo „max“ | X (přítomen) |
| poznámky | komentáře, plus odkaz na seznam v AVIFu |

### Druhy

Rozšíření páruje druhy podle latinských jmen. Kde se taxonomie eBirdu a AVIFu liší, používá ruční převodní tabulku. Například vrána šedá je v eBirdu samostatný druh, kdežto v AVIFu poddruh vrány obecné. Párování pokrývá všechny ptačí taxony AVIFu. Hybridy a exotické druhy, které AVIF nevede, se nepřenesou a rozšíření je vypíše.

## Časté otázky a potíže

**Rozšíření nenašlo můj checklist.**
- Zkontroluj, že máš v záložce **Propojení účtů** jméno přesně jako u checklistů v eBirdu, včetně diakritiky.
- Hledají se jen checklisty z Česka. AVIF jiné nepřijímá.
- Nový checklist se v hledání může objevit až později, eBird ho do denního přehledu nejspíš zařazuje se zpožděním.
- Checklist načteš i vložením odkazu na něj. Pokud k němu eBird zatím neposkytl polohu, zadej v kartě souřadnice ručně (třeba `48.8277, 16.9853`), nebo to zkus později přes **Zkusit znovu**.

**Přenesou se i citlivé druhy?**
Samy ne. Citlivé druhy (třeba tetřeva hlušce nebo raroha velkého) eBird jiným aplikacím nevydává, ani když jde o tvůj checklist. Přelet ale podle celkového počtu druhů pozná, že něco chybí, a nabídne ti doplnění. Bez doplnění se seznam uloží jako částečný. Když jsi seznam přenesl(a) verzí 1.1.0 nebo starší a citlivý druh v něm byl, zkontroluj ho v AVIFu: druh v něm chybí a seznam může být označený jako kompletní.

**Rozšíření píše „eBird odmítl API klíč“.**
Klíč je zkopírovaný špatně (chybí znak, mezera navíc), nebo byl zrušen. Na [ebird.org/api/keygen](https://ebird.org/api/keygen) si ho zobraz znovu a vlož ho celý.

**Rozšíření píše „Přihlášení k AVIFu vypršelo“.**
V záložce **Propojení účtů** se odhlas a znovu přihlas.

**Omylem jsem něco odeslal do AVIFu.**
Otevři seznam v AVIFu (štítek **V AVIFu**) a uprav nebo smaž ho přímo tam. Když ho smažeš a budeš ho chtít poslat znovu, klikni u checklistu v rozšíření na **Přenést znovu**.

**Pošle se něco dvakrát, když rozšíření přeinstaluju?**
Nemělo by. Seznam přenesených checklistů se přeinstalací sice smaže, ale Přelet si ho doplní z AVIFu: pozná své seznamy podle poznámky „Převedeno z eBirdu“ s odkazem na checklist. Kontroluje to po načtení checklistů a znovu těsně před odesláním. Stejně to funguje i na druhém počítači. Když ale poznámku v AVIFu smažeš nebo u seznamu změníš datum na starší, Přelet ho poznat nemusí.

**Odešle se něco samo, bez mého potvrzení?**
Ne. Do AVIFu se odesílá jen po kliknutí na **Odeslat** a potvrzení.

**Kdo uvidí přenesená data?**
Stejní lidé jako u jakéhokoli tvého seznamu v AVIFu. Platí viditelnost podle nastavení tvého účtu v AVIFu a utajení vzácných druhů podle pravidel ČSO.

**Funguje to i na Slovensku?**
Zatím ne. AVIF přijímá jen pozorování z Česka.

**Jak rozšíření odinstaluju?**
Na `chrome://extensions` klikni u rozšíření na **Odstranit**. Smažou se tím i všechna uložená nastavení.

### Hlášení chyb

Narazil(a) jsi na chybu nebo máš nápad? Klikni v patičce rozšíření na **Nahlásit problém**, u nečekaných chyb je stejné tlačítko přímo vedle hlášky. Napiš, co se stalo, a klikni na **Otevřít e-mail**. Přelet připraví zprávu s verzí, prohlížečem a chybovou hláškou, ty ji uvidíš a odešleš ze své pošty. API klíč, heslo ani přihlášení v ní nejsou. Napsat můžeš i přímo na [prelet@janvalach.cz](mailto:prelet@janvalach.cz).

Druhá možnost je založit [issue na GitHubu](../../issues/new). Issue je veřejné, nepiš do něj nic, co nemá vidět každý.

## Soukromí a bezpečnost

Přelet nemá vlastní server a s údaji pracuje až poté, co s tím vyslovíš souhlas. API klíč, jméno v eBirdu, přihlašovací token a seznam přenesených checklistů se ukládají ve tvém prohlížeči. Data putují šifrovaně přímo mezi tvým prohlížečem a servery eBirdu a birds.cz. Autor k nim nemá přístup, dostane jen hlášení problému, které mu sám pošleš. Podrobnosti jsou v [zásadách ochrany soukromí](PRIVACY.md).

## Pro vývojáře

Čisté JavaScript rozšíření (Manifest V3) bez závislostí a bez build kroku.

```
npm test            # testy převodů (Node 20+)
npm run taxonomy    # znovu vygeneruje data/taxonomy.json z aktuálních taxonomií eBirdu a AVIFu
npm version patch   # nová verze (oprava; `minor` = nová funkce), vytvoří i commit a tag
npm run zip         # balíček pro Chrome Web Store
```

Číslo verze se nikde nepřepisuje ručně. `npm version` ho zvýší v `package.json`, přenese do `manifest.json` a patička rozšíření ho čte odtud.

| Soubor | Co dělá |
|---|---|
| `src/lib/convert.js` | převody mezi formáty (čisté funkce, testované) |
| `src/lib/ebird.js` | klient [eBird API 2.0](https://documenter.getpostman.com/view/664302/S1ENwy59) (jen čtení) |
| `src/lib/avif.js` | klient [API AVIFu v3](https://avif.birds.cz/api/v3/docs/) |
| `src/lib/storage.js` | úložiště prohlížeče, souhlas a jeho kontrola před každým požadavkem |
| `src/lib/report.js` | text hlášení problému (čisté funkce, testované) |
| `src/lib/text.js` | skloňování počtů |
| `src/lib/taxonomy-build.js` | párování taxonomií a ruční výjimky |
| `data/taxonomy.json` | vygenerovaná převodní tabulka druhů |
| `src/app.*` | uživatelské rozhraní |
| `src/fonts/` | písmo Rubik, načítá se jen odtud |
| `src/img/` | obrázky ledňáčka pro světlý a tmavý režim a pro úzké okno |

Technické poznámky:
- Detail checklistu v eBird API neobsahuje souřadnice. Rozšíření je proto hledá v denním přehledu checklistů kraje, u hotspotů záložně v jejich detailu.
- Když polohu nemá přehled ani detail hotspotu, vyhodí klient `NoLocationError` a karta nabídne ruční souřadnice. Chyby sítě, klíče a serveru zůstávají chybami.
- Citlivé druhy eBird API v poli `obs` vynechá, ale do `numSpecies` je započítá. Rozdíl mezi `numSpecies` (vyšší hodnota z detailu a denního přehledu) a počtem viditelných druhů je počet skrytých druhů. Když `numSpecies` chybí, úplnost nejde ověřit.
- `species` v `data/taxonomy.json` říká, jako který druh se kód eBirdu počítá: poddruhy a formy podle `reportAs` jako jejich druh. Kódy, které se jako druh nepočítají (`spuh`, `slash`, `hybrid`) nebo u kterých to není jisté (domácí formy), v něm nejsou. Obsahuje i druhy bez protějšku v AVIFu, aby nevypadaly jako skryté.
- Vlastní checklisty eBird API nevypisuje. Hledají se v denních přehledech za ČR podle zobrazovaného jména, které přehled jako jediný údaj o autorovi obsahuje. Shoda podle jména není ověření autora, proto se takové výsledky předem nevybírají. Když přehled narazí na strop 200 checklistů za den, rozšíření se ptá po krajích.
- Přihlášení k AVIFu má v úložišti svou verzi (`avifSession`). Klient AVIFu ji ověřuje před každým požadavkem a obnovený token uloží jen pod verzí, se kterou začal, takže starší karta nemůže jednat ani ukládat tokeny za jiný účet.
- Klienti eBirdu a AVIFu posílají požadavky přes `consentFetch`, který před každým z nich ověří souhlas v úložišti. Odvolání souhlasu tak zastaví i rozběhnuté hledání a odesílání.
- Text poznámky „Převedeno z eBirdu: …“ neměň. Podle něj se poznají přenesené checklisty.
- API AVIFu přijímá požadavky z webových stránek jen z vlastní domény. Rozšíření má hostitele povolené v manifestu, takže potřebuje jen přihlášení uživatele.

Úpravu párování druhů (pole `OVERRIDES` v `taxonomy-build.js`) nebo jinou opravu pošli jako pull request.

## Licence

[MIT](LICENSE). Písmo [Rubik](https://github.com/googlefonts/rubik) má licenci SIL Open Font License 1.1, její text je v [src/fonts/OFL.txt](src/fonts/OFL.txt).
