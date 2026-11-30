// Thin wrappers over vetted, synchronous crypto primitives so the password
// verifier (and the Web Workers) can call them without async overhead.
import { md5 as md5hash } from "js-md5";
import { sha256 as sha256hash } from "js-sha256";
import { sha384 as sha384hash, sha512 as sha512hash } from "js-sha512";
import { ModeOfOperation } from "aes-js";

export function md5(data: Uint8Array): Uint8Array {
  return new Uint8Array(md5hash.arrayBuffer(data));
}

export function sha256(data: Uint8Array): Uint8Array {
  return new Uint8Array(sha256hash.arrayBuffer(data));
}

export function sha384(data: Uint8Array): Uint8Array {
  return new Uint8Array(sha384hash.arrayBuffer(data));
}

export function sha512(data: Uint8Array): Uint8Array {
  return new Uint8Array(sha512hash.arrayBuffer(data));
}

/** RC4 symmetric stream cipher (encrypt == decrypt). */
export function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i++) s[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 0xff;
    const t = s[i];
    s[i] = s[j];
    s[j] = t;
  }
  const out = new Uint8Array(data.length);
  let a = 0;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + 1) & 0xff;
    b = (b + s[a]) & 0xff;
    const t = s[a];
    s[a] = s[b];
    s[b] = t;
    out[i] = data[i] ^ s[(s[a] + s[b]) & 0xff];
  }
  return out;
}

/** AES-128-CBC encryption, no padding. `data.length` must be a multiple of 16. */
export function aes128CbcEncryptNoPad(
  key: Uint8Array,
  iv: Uint8Array,
  data: Uint8Array,
): Uint8Array {
  const cbc = new ModeOfOperation.cbc(key, iv);
  return cbc.encrypt(data);
}
