import { CrackStatus } from "../crack/types";

interface Props {
  status: CrackStatus;
  fileName: string | null;
  foundPassword: string | null;
  downloadUrl: string | null;
  downloadName: string;
  errorMsg: string | null;
  decrypting: boolean;
  onReset: () => void;
  onDeepSearch: () => void;
}

export default function ResultPanel({
  status,
  foundPassword,
  downloadUrl,
  downloadName,
  errorMsg,
  decrypting,
  onReset,
  onDeepSearch,
}: Props) {
  if (status === "found") {
    const shown =
      foundPassword === "" ? "(prázdné – jen vlastnické heslo)" : foundPassword;
    return (
      <div className="card result result--ok">
        <div className="result__icon" aria-hidden="true">🎉</div>
        <h2 className="result__title">Heslo uhodnuto!</h2>
        <p className="result__lead">
          Heslo tohoto dokumentu bylo: <code className="result__pw">{shown}</code>
        </p>
        <p className="result__sub">
          Odvozené z data narození / rodného čísla – přesně proto je taková ochrana
          jen zdání bezpečí.
        </p>
        {decrypting ? (
          <p className="result__sub">Odemykám dokument pomocí qpdf…</p>
        ) : downloadUrl ? (
          <a className="btn btn--primary" href={downloadUrl} download={downloadName}>
            ⬇ Stáhnout odemčené PDF
          </a>
        ) : null}
        <button className="btn btn--ghost" onClick={onReset}>
          Odemknout další
        </button>
      </div>
    );
  }

  if (status === "not-found") {
    return (
      <div className="card result">
        <div className="result__icon" aria-hidden="true">🤔</div>
        <h2 className="result__title">Heslo se nepodařilo uhodnout</h2>
        <p className="result__sub">
          V tomto případě heslo zřejmě není odvozené z data narození ani z rodného
          čísla – nebo je mimo prohledávaný rozsah. Můžete zkusit důkladnější hledání
          (je výrazně pomalejší).
        </p>
        <button className="btn btn--primary" onClick={onDeepSearch}>
          Zkusit důkladné hledání
        </button>
        <button className="btn btn--ghost" onClick={onReset}>
          Nahrát jiný soubor
        </button>
      </div>
    );
  }

  if (status === "not-encrypted") {
    return (
      <div className="card result">
        <div className="result__icon" aria-hidden="true">✅</div>
        <h2 className="result__title">Tento PDF není zamčený</h2>
        <p className="result__sub">Dokument není chráněný heslem, není co odemykat.</p>
        <button className="btn btn--ghost" onClick={onReset}>
          Nahrát jiný soubor
        </button>
      </div>
    );
  }

  if (status === "unsupported" || status === "error") {
    return (
      <div className="card result result--err">
        <div className="result__icon" aria-hidden="true">⚠️</div>
        <h2 className="result__title">
          {status === "unsupported" ? "Nepodporovaný dokument" : "Něco se pokazilo"}
        </h2>
        <p className="result__sub">{errorMsg ?? "Neznámá chyba."}</p>
        <button className="btn btn--ghost" onClick={onReset}>
          Nahrát jiný soubor
        </button>
      </div>
    );
  }

  return null;
}
