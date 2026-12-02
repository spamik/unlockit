import { useCallback, useRef, useState } from "react";
import Header from "./components/Header";
import UploadDropzone from "./components/UploadDropzone";
import ProgressPanel from "./components/ProgressPanel";
import ResultPanel from "./components/ResultPanel";
import Articles from "./components/Articles";
import Sidebar from "./components/Sidebar";
import { parseEncryption } from "./crack/pdfEncryption";
import { Cracker } from "./crack/crackController";
import { decryptPdf } from "./crack/decrypt";
import { CrackStatus, EncryptParams, Progress } from "./crack/types";
import { MIN_AGE_YEARS, MAX_AGE_YEARS } from "./config";

export default function App() {
  const [status, setStatus] = useState<CrackStatus>("idle");
  const [fileName, setFileName] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [foundPassword, setFoundPassword] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [cipherLabel, setCipherLabel] = useState<string | null>(null);

  const bytesRef = useRef<Uint8Array | null>(null);
  const paramsRef = useRef<EncryptParams | null>(null);
  const crackerRef = useRef<Cracker | null>(null);
  const urlRef = useRef<string | null>(null);

  const resetDownload = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setDownloadUrl(null);
  };

  const startCrack = useCallback(async (deepSuffix: boolean) => {
    const params = paramsRef.current;
    const bytes = bytesRef.current;
    if (!params || !bytes) return;

    setStatus("cracking");
    setProgress(null);
    resetDownload();

    const cracker = new Cracker();
    crackerRef.current = cracker;

    let found: string | null = null;
    try {
      found = await cracker.run(
        params,
        { minAgeYears: MIN_AGE_YEARS, maxAgeYears: MAX_AGE_YEARS, deepSuffix },
        {
          onProgress: (p) => setProgress(p),
          onTierStart: (tier, label, total) =>
            setProgress({ tried: 0, total, tier, tierLabel: label, ratePerSec: 0, elapsedMs: 0 }),
        },
      );
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
      setStatus("error");
      return;
    }

    if (crackerRef.current !== cracker) return; // superseded/cancelled

    if (found === null) {
      setStatus("not-found");
      return;
    }

    setFoundPassword(found);
    setStatus("found");

    // Produce the password-free PDF with qpdf.
    setDecrypting(true);
    try {
      const out = await decryptPdf(bytes, found);
      const url = URL.createObjectURL(new Blob([out as BlobPart], { type: "application/pdf" }));
      urlRef.current = url;
      setDownloadUrl(url);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
      setStatus("error");
    } finally {
      setDecrypting(false);
    }
  }, []);

  const onFile = useCallback(
    async (file: File) => {
      resetDownload();
      setFoundPassword(null);
      setErrorMsg(null);
      setFileName(file.name);
      setStatus("parsing");

      const bytes = new Uint8Array(await file.arrayBuffer());
      bytesRef.current = bytes;

      const res = parseEncryption(bytes);
      if (res.kind === "not-encrypted") {
        setStatus("not-encrypted");
        return;
      }
      if (res.kind === "unsupported") {
        setErrorMsg(res.reason);
        setStatus("unsupported");
        return;
      }
      paramsRef.current = res.params;
      const { r, cfMethod } = res.params;
      setCipherLabel(
        r >= 5
          ? "AES-256"
          : r === 4
            ? cfMethod === "AESV3"
              ? "AES-256"
              : cfMethod === "AESV2"
                ? "AES-128"
                : "RC4-128"
            : "RC4",
      );
      void startCrack(false);
    },
    [startCrack],
  );

  const onCancel = useCallback(() => {
    crackerRef.current?.cancel();
    crackerRef.current = null;
    setStatus("cancelled");
  }, []);

  const onReset = useCallback(() => {
    crackerRef.current?.cancel();
    crackerRef.current = null;
    bytesRef.current = null;
    paramsRef.current = null;
    resetDownload();
    setFileName(null);
    setFoundPassword(null);
    setErrorMsg(null);
    setProgress(null);
    setCipherLabel(null);
    setStatus("idle");
  }, []);

  const busy = status === "parsing" || status === "cracking";
  const downloadName = fileName ? fileName.replace(/\.pdf$/i, "") + "-odemceno.pdf" : "odemceno.pdf";

  return (
    <div className="page">
      <Header />

      <div className="layout">
        <main className="main">
          <section className="hero card">
            <UploadDropzone disabled={busy} onFile={onFile} />
            {fileName && status !== "idle" && (
              <p className="hero__file">
                Soubor: <strong>{fileName}</strong>
              </p>
            )}
          </section>

          {status === "parsing" && (
            <div className="card progress">
              <strong>Analyzuji dokument…</strong>
            </div>
          )}

          {status === "cracking" && (
            <ProgressPanel progress={progress} cipherLabel={cipherLabel} onCancel={onCancel} />
          )}

          {(status === "found" ||
            status === "not-found" ||
            status === "not-encrypted" ||
            status === "unsupported" ||
            status === "error") && (
            <ResultPanel
              status={status}
              fileName={fileName}
              foundPassword={foundPassword}
              downloadUrl={downloadUrl}
              downloadName={downloadName}
              errorMsg={errorMsg}
              decrypting={decrypting}
              onReset={onReset}
              onDeepSearch={() => void startCrack(true)}
            />
          )}

          {status === "cancelled" && (
            <div className="card result">
              <h2 className="result__title">Hledání zrušeno</h2>
              <button className="btn btn--ghost" onClick={onReset}>
                Nahrát jiný soubor
              </button>
            </div>
          )}

          <Articles />
        </main>

        <Sidebar />
      </div>

      <footer className="footer">
        <p>
          Odemkni to · ukázka slabosti hesel odvozených z data narození · vše běží
          lokálně ve vašem prohlížeči
        </p>
      </footer>
    </div>
  );
}
