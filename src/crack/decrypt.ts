// Final step: given the discovered user password, use qpdf (WASM) to write a
// brand-new PDF with all encryption removed. Runs entirely in the browser.
import createModule from "@neslinesli93/qpdf-wasm";

export async function decryptPdf(input: Uint8Array, password: string): Promise<Uint8Array> {
  const qpdf = await (createModule as unknown as (opts: Record<string, unknown>) => Promise<any>)({
    locateFile: () => `${import.meta.env.BASE_URL}qpdf.wasm`,
    noInitialRun: true,
    print: () => {},
    printErr: () => {},
  });

  const FS = qpdf.FS as {
    writeFile: (p: string, d: Uint8Array) => void;
    readFile: (p: string) => Uint8Array;
  };

  FS.writeFile("/in.pdf", input);

  let code = 0;
  try {
    code = qpdf.callMain(["--password=" + password, "--decrypt", "/in.pdf", "/out.pdf"]);
  } catch {
    // Emscripten may raise an ExitStatus even on success; rely on the output file.
  }

  let out: Uint8Array | null = null;
  try {
    out = FS.readFile("/out.pdf");
  } catch {
    out = null;
  }
  if (!out || out.length === 0) {
    throw new Error("qpdf se nepodařilo odemknout dokument (kód " + code + ").");
  }
  return out;
}
