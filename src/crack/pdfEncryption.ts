// Minimal, dependency-free extraction of the Standard Security Handler
// parameters from a PDF. We only need /Encrypt (+ its object) and the trailer
// /ID — never the body — and the /Encrypt dictionary is, per spec, always a
// directly reachable indirect object (never inside an object stream).
import { EncryptParams } from "./types";

export type ParseResult =
  | { kind: "not-encrypted" }
  | { kind: "unsupported"; reason: string }
  | { kind: "ok"; params: EncryptParams };

function latin1(bytes: Uint8Array): string {
  let s = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
  }
  return s;
}

const isWs = (b: number) =>
  b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0x0c || b === 0x00;

// Walk a balanced << ... >> dictionary, stepping over literal and hex strings.
// `open` points at the first '<' of the opening '<<'. Returns index after '>>'.
function findDictEnd(bytes: Uint8Array, open: number): number {
  let i = open;
  let depth = 0;
  const n = bytes.length;
  while (i < n) {
    const c = bytes[i];
    if (c === 0x3c && bytes[i + 1] === 0x3c) {
      depth++;
      i += 2;
    } else if (c === 0x3e && bytes[i + 1] === 0x3e) {
      depth--;
      i += 2;
      if (depth === 0) return i;
    } else if (c === 0x28) {
      i = skipLiteral(bytes, i);
    } else if (c === 0x3c) {
      // single '<' => hex string
      i++;
      while (i < n && bytes[i] !== 0x3e) i++;
      i++;
    } else {
      i++;
    }
  }
  return n;
}

function skipLiteral(bytes: Uint8Array, start: number): number {
  let i = start + 1;
  let depth = 1;
  const n = bytes.length;
  while (i < n) {
    const c = bytes[i];
    if (c === 0x5c) {
      i += 2;
      continue;
    }
    if (c === 0x28) depth++;
    else if (c === 0x29) {
      depth--;
      if (depth === 0) return i + 1;
    }
    i++;
  }
  return n;
}

function parseLiteral(bytes: Uint8Array, start: number): Uint8Array {
  const out: number[] = [];
  let i = start + 1;
  let depth = 1;
  const n = bytes.length;
  while (i < n) {
    const c = bytes[i];
    if (c === 0x5c) {
      const d = bytes[i + 1];
      if (d >= 0x30 && d <= 0x37) {
        let oct = 0;
        let k = 0;
        i++;
        while (k < 3 && bytes[i] >= 0x30 && bytes[i] <= 0x37) {
          oct = oct * 8 + (bytes[i] - 0x30);
          i++;
          k++;
        }
        out.push(oct & 0xff);
        continue;
      }
      switch (d) {
        case 0x6e: out.push(0x0a); break; // \n
        case 0x72: out.push(0x0d); break; // \r
        case 0x74: out.push(0x09); break; // \t
        case 0x62: out.push(0x08); break; // \b
        case 0x66: out.push(0x0c); break; // \f
        case 0x0a: break; // line continuation
        case 0x0d: if (bytes[i + 2] === 0x0a) i++; break;
        default: out.push(d); break; // \( \) \\ and literal
      }
      i += 2;
      continue;
    }
    if (c === 0x28) {
      depth++;
      out.push(c);
      i++;
      continue;
    }
    if (c === 0x29) {
      depth--;
      if (depth === 0) break;
      out.push(c);
      i++;
      continue;
    }
    out.push(c);
    i++;
  }
  return new Uint8Array(out);
}

function parseHex(bytes: Uint8Array, start: number): Uint8Array {
  let hex = "";
  let i = start + 1;
  const n = bytes.length;
  while (i < n && bytes[i] !== 0x3e) {
    const c = bytes[i];
    if ((c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x46) || (c >= 0x61 && c <= 0x66)) {
      hex += String.fromCharCode(c);
    }
    i++;
  }
  if (hex.length % 2 === 1) hex += "0";
  const out = new Uint8Array(hex.length / 2);
  for (let k = 0; k < out.length; k++) out[k] = parseInt(hex.substr(k * 2, 2), 16);
  return out;
}

// Read a string value (literal or hex) that follows a name key inside a dict.
function readStringValue(bytes: Uint8Array, dictStart: number, dictEnd: number, key: string): Uint8Array | null {
  const sub = latin1(bytes.subarray(dictStart, dictEnd));
  const re = new RegExp("/" + key + "(?![A-Za-z0-9])");
  const m = re.exec(sub);
  if (!m) return null;
  let i = dictStart + m.index + key.length + 1;
  while (i < dictEnd && isWs(bytes[i])) i++;
  if (bytes[i] === 0x28) return parseLiteral(bytes, i);
  if (bytes[i] === 0x3c) return parseHex(bytes, i);
  return null;
}

function readInt(dictText: string, key: string): number | null {
  const m = new RegExp("/" + key + "(?![A-Za-z0-9])\\s*(-?\\d+)").exec(dictText);
  return m ? parseInt(m[1], 10) : null;
}

export function parseEncryption(bytes: Uint8Array): ParseResult {
  const text = latin1(bytes);

  // --- locate the /Encrypt dictionary -------------------------------------
  let dictStart = -1;
  let dictEnd = -1;
  const ref = /\/Encrypt\s+(\d+)\s+(\d+)\s+R/.exec(text);
  if (ref) {
    const objNum = ref[1];
    const gen = ref[2];
    const objRe = new RegExp("(?:^|[^0-9])" + objNum + "\\s+" + gen + "\\s+obj");
    const om = objRe.exec(text);
    if (!om) return { kind: "unsupported", reason: "Objekt /Encrypt nebyl nalezen." };
    const open = text.indexOf("<<", om.index + om[0].length);
    if (open === -1) return { kind: "unsupported", reason: "Slovník /Encrypt nebyl nalezen." };
    dictStart = open;
    dictEnd = findDictEnd(bytes, open);
  } else {
    const inlineRe = /\/Encrypt\s*<</.exec(text);
    if (!inlineRe) return { kind: "not-encrypted" };
    const open = text.indexOf("<<", inlineRe.index);
    dictStart = open;
    dictEnd = findDictEnd(bytes, open);
  }

  const dictText = latin1(bytes.subarray(dictStart, dictEnd));

  if (!/\/Filter\s*\/Standard/.test(dictText)) {
    return { kind: "unsupported", reason: "PDF používá jiný než standardní (heslový) způsob ochrany." };
  }

  const v = readInt(dictText, "V") ?? 0;
  const r = readInt(dictText, "R") ?? 0;
  const p = readInt(dictText, "P") ?? 0;
  const lengthBits = readInt(dictText, "Length") ?? 40;

  const o = readStringValue(bytes, dictStart, dictEnd, "O");
  const u = readStringValue(bytes, dictStart, dictEnd, "U");
  if (!o || !u) return { kind: "unsupported", reason: "Chybí hodnoty /O nebo /U." };
  const oe = readStringValue(bytes, dictStart, dictEnd, "OE") ?? undefined;
  const ue = readStringValue(bytes, dictStart, dictEnd, "UE") ?? undefined;

  const encryptMetadata = !/\/EncryptMetadata\s+false/.test(dictText);

  let cfMethod: EncryptParams["cfMethod"] = "V2";
  if (v >= 5) cfMethod = "AESV3";
  else if (v === 4) {
    if (/\/CFM\s*\/AESV3/.test(dictText)) cfMethod = "AESV3";
    else if (/\/CFM\s*\/AESV2/.test(dictText)) cfMethod = "AESV2";
    else if (/\/CFM\s*\/V2/.test(dictText)) cfMethod = "V2";
    else if (/\/StmF\s*\/Identity/.test(dictText)) cfMethod = "Identity";
  }

  // Key length (bytes) for the MD5-based derivation. AESV2 is always 128-bit and
  // AESV3 always 256-bit regardless of /Length; only RC4 (V2) is variable.
  let keyLengthBytes: number;
  if (r >= 5) keyLengthBytes = 32;
  else if (cfMethod === "AESV2") keyLengthBytes = 16;
  else if (r === 2) keyLengthBytes = 5;
  else keyLengthBytes = Math.max(5, Math.min(16, Math.round(lengthBits / 8))); // R3/R4 RC4

  if (r < 2 || r > 6) {
    return { kind: "unsupported", reason: `Nepodporovaná revize zabezpečení R=${r}.` };
  }

  // --- trailer /ID (first element) -----------------------------------------
  let id0: Uint8Array = new Uint8Array(0);
  let idSearch = text.lastIndexOf("/ID");
  while (idSearch !== -1) {
    let i = idSearch + 3;
    while (i < bytes.length && isWs(bytes[i])) i++;
    if (bytes[i] === 0x5b) {
      // '['
      i++;
      while (i < bytes.length && isWs(bytes[i])) i++;
      if (bytes[i] === 0x3c) {
        id0 = parseHex(bytes, i);
        break;
      }
      if (bytes[i] === 0x28) {
        id0 = parseLiteral(bytes, i);
        break;
      }
    }
    idSearch = text.lastIndexOf("/ID", idSearch - 1);
  }

  return {
    kind: "ok",
    params: { v, r, keyLengthBytes, o, u, oe, ue, p, id0, encryptMetadata, cfMethod },
  };
}
