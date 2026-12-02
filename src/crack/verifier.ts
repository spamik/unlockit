// PDF Standard Security Handler — USER password verification (ISO 32000-1 §7.6.3,
// ISO 32000-2 §7.6.4). We only need to confirm a candidate equals the user
// password; the actual decryption is delegated to qpdf once we have the string.
//
// Revisions:
//   R2/R3/R4 -> MD5-based key derivation + RC4 check against /U (Algorithm 4/5).
//   R5       -> SHA-256(password + validation salt) against /U[0..32].
//   R6       -> iterated hash (Algorithm 2.B) against /U[0..32].
import { EncryptParams } from "./types";
import { md5, sha256, sha384, sha512, rc4 } from "./crypto";
import { expandKey128, cbcEncryptInPlace } from "./fastAes";

const PAD = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

function concat(...parts: Uint8Array[]): Uint8Array {
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/** Latin-1/ASCII byte encoding. Our candidates are only digits and '/', so this
 *  is identical to the UTF-8/SASLprep form R6 expects. */
export function passwordToBytes(pw: string): Uint8Array {
  const out = new Uint8Array(pw.length);
  for (let i = 0; i < pw.length; i++) out[i] = pw.charCodeAt(i) & 0xff;
  return out;
}

function eq(a: Uint8Array, b: Uint8Array, n: number): boolean {
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false;
  return true;
}

// Algorithm 2.B (R6 iterated hash). userData is empty for the user-password
// check. Uses a reusable K1 buffer and the fast T-table AES to minimise work in
// this very hot loop (AES-CBC dominates R6 cost).
function hashR6(pw: Uint8Array, salt: Uint8Array, userData: Uint8Array): Uint8Array {
  let k = sha256(concat(pw, salt, userData));
  // k grows to at most 64 bytes (SHA-512); size the scratch buffer for the max.
  const k1 = new Uint8Array((pw.length + 64 + userData.length) * 64);
  let e: Uint8Array = new Uint8Array([0]);
  let round = 0;
  while (round < 64 || e[e.length - 1] > round - 32) {
    const blockLen = pw.length + k.length + userData.length;
    for (let t = 0; t < 64; t++) {
      const base = t * blockLen;
      k1.set(pw, base);
      k1.set(k, base + pw.length);
      if (userData.length) k1.set(userData, base + pw.length + k.length);
    }
    const view = k1.subarray(0, blockLen * 64);
    const rk = expandKey128(k.subarray(0, 16));
    cbcEncryptInPlace(rk, k.subarray(16, 32), view);
    e = view;
    let rem = 0;
    for (let t = 0; t < 16; t++) rem += e[t]; // 256 % 3 == 1 => byte sum mod 3 == number mod 3
    rem %= 3;
    k = rem === 0 ? sha256(e) : rem === 1 ? sha384(e) : sha512(e);
    round++;
  }
  return k.subarray(0, 32);
}

/** A reusable, allocation-light verifier bound to one PDF's encryption params. */
export class PasswordVerifier {
  private readonly p: EncryptParams;
  // Precomputed constant tail of the R2–R4 MD5 input (everything after the 32-byte
  // padded password): O + P(LE) + ID0 [+ 0xFFFFFFFF].
  private readonly md5Input: Uint8Array | null = null;
  private readonly validationSalt: Uint8Array | null = null;

  constructor(params: EncryptParams) {
    this.p = params;
    if (params.r <= 4) {
      const pBytes = new Uint8Array(4);
      const pu = params.p >>> 0;
      pBytes[0] = pu & 0xff;
      pBytes[1] = (pu >>> 8) & 0xff;
      pBytes[2] = (pu >>> 16) & 0xff;
      pBytes[3] = (pu >>> 24) & 0xff;
      const extra =
        params.r >= 4 && !params.encryptMetadata ? new Uint8Array([0xff, 0xff, 0xff, 0xff]) : new Uint8Array(0);
      const tail = concat(params.o, pBytes, params.id0, extra);
      this.md5Input = new Uint8Array(32 + tail.length);
      this.md5Input.set(tail, 32);
    } else {
      this.validationSalt = params.u.subarray(32, 40);
    }
  }

  test(password: string): boolean {
    const pw = passwordToBytes(password);
    return this.p.r <= 4 ? this.testR234(pw) : this.testR56(pw);
  }

  private testR234(pw: Uint8Array): boolean {
    const n = this.p.keyLengthBytes;
    const input = this.md5Input!;
    // Padded password occupies the first 32 bytes.
    const m = Math.min(pw.length, 32);
    input.set(pw.subarray(0, m), 0);
    input.set(PAD.subarray(0, 32 - m), m);

    let key = md5(input);
    if (this.p.r >= 3) {
      for (let i = 0; i < 50; i++) key = md5(key.subarray(0, n));
    }
    key = key.subarray(0, n);

    if (this.p.r === 2) {
      const u = rc4(key, PAD);
      return eq(u, this.p.u, 32);
    }
    // R3/R4 (Algorithm 5)
    let enc = rc4(key, md5(concat(PAD, this.p.id0)));
    const k2 = new Uint8Array(n);
    for (let i = 1; i <= 19; i++) {
      for (let j = 0; j < n; j++) k2[j] = key[j] ^ i;
      enc = rc4(k2, enc);
    }
    return eq(enc, this.p.u, 16);
  }

  private testR56(pw: Uint8Array): boolean {
    const salt = this.validationSalt!;
    const hash =
      this.p.r === 5 ? sha256(concat(pw, salt)) : hashR6(pw, salt, new Uint8Array(0));
    return eq(hash, this.p.u, 32);
  }
}
