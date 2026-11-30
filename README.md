# 🔓 Odemkni to

Webová aplikace, která běží **výhradně v prohlížeči** a demonstruje, proč je
**datum narození** nebo **rodné číslo** jako heslo k PDF k ničemu.

Mnoho institucí v ČR posílá lidem PDF „chráněné“ heslem, kterým je datum
narození nebo rodné číslo. To je ale veřejně dohledatelná a snadno uhodnutelná
informace. Tahle appka to ukáže naživo: nahrajete zamčené PDF, **nic nezadáváte**,
a prohlížeč heslo sám uhodne a nabídne odemčený dokument ke stažení.

> Vše probíhá lokálně ve vašem prohlížeči. Dokument ani uhodnuté heslo se nikam
> neodesílají, nic se neukládá na server.

## Jak to funguje

1. **Analýza** – z PDF se přečtou parametry šifrování (standardní bezpečnostní
   handler, revize R2–R6: RC4, AES-128, AES-256).
2. **Hádání hesla** probíhá paralelně ve **Web Workerech** (na všech jádrech CPU).
   Kandidáti se zkoušejí po fázích od nejpravděpodobnějších:
   - **Fáze 1 – datum narození:** `YYYYMMDD`, `DDMMYYYY`, `DD.MM.YYYY`, `YYMMDD`
     a ženská varianta s měsícem +50. (okamžité)
   - **Fáze 2 – rodné číslo:** `YYMMDD` + 3- nebo 4místná přípona, se `/` i bez,
     pro muže i ženy. U 10místných variant se využívá **kontrolní číslice
     (dělitelnost 11)**, což prostor výrazně zmenší.
   - **Fáze 3 – důkladné hledání (volitelné):** všechny přípony `0000–9999`
     a varianty s plným rokem. Výrazně pomalejší, spouští se na vyžádání.
   Prohledává se rozsah dat narození pro věk **15–110 let**.
   Ověření jednoho hesla nevyžaduje nové parsování PDF – počítá se jen odvození
   klíče a porovnání proti `/U` (viz `src/crack/verifier.ts`).
3. **Odemčení** – jakmile je heslo nalezeno, [qpdf](https://qpdf.sourceforge.io/)
   (WebAssembly) zapíše nové PDF **bez jakékoli ochrany** a to se stáhne.

### Poctivá poznámka k rychlosti

Hesla, která jsou **prostě datum narození**, padnou okamžitě. Běžné **rodné
číslo** padne díky kontrolní číslici řádově v sekundách až minutách (prostor
cca 290 milionů hesel, prohledávaný paralelně, s okamžitým ukončením po nálezu).
Dokumenty se skutečně silným heslem appka neuhodne – a to je přesně ten rozdíl,
který chce ukázat. AES-256 (R6) je na ověření jednoho hesla pomalejší.

## Vývoj

```bash
npm install
npm run dev      # vývojový server (Vite)
npm run build    # produkční build do dist/
npm run preview  # náhled produkčního buildu
```

Technologie: **React + TypeScript + Vite**, Web Workers, `@neslinesli93/qpdf-wasm`.
Žádný backend.

## Docker

```bash
docker build -t odemkni-to .
docker run --rm -p 8080:80 odemkni-to
# -> http://localhost:8080
```

Image je statický web servírovaný přes nginx (viz `Dockerfile`, `nginx.conf`).

## CI/CD (GitLab)

`.gitlab-ci.yml` má dvě fáze:
- **build** – `npm ci` + `npm run build`, artefakt `dist/`,
- **docker** – sestavení image přes Kaniko a push do GitLab Container Registry
  (`$CI_REGISTRY_IMAGE:<sha>` a na výchozí větvi i `:latest`).

## Co doplnit později

- `src/config.ts` – odkaz na zdrojový kód a na „kup mi pivo".
- `src/components/Articles.tsx` – texty článků (teď lorem ipsum).

## Struktura

```
src/
  App.tsx                 stav aplikace a orchestrace
  components/             Header, UploadDropzone, ProgressPanel, ResultPanel, Articles, Sidebar
  crack/
    pdfEncryption.ts      čtení parametrů /Encrypt a /ID z PDF
    candidates.ts         generátor hesel (data narození, rodná čísla) + počty
    verifier.ts           ověření hesla (Standard Security Handler R2–R6)
    crypto.ts             MD5 / SHA / RC4 / AES primitiva
    cracker.worker.ts     vlákno prohledávání
    crackController.ts    řízení vláken, fáze, průběh
    decrypt.ts            qpdf-wasm: zápis odemčeného PDF
```

## Právní / etická poznámka

Nástroj slouží k odemykání **vlastních** dokumentů a k osvětě o slabých heslech.
Nepoužívejte ho na cizí dokumenty bez oprávnění.
