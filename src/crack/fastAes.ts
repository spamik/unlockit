// Compact T-table AES-128 (encrypt only) for the R6 (AES-256) password hash,
// which spends almost all its time in AES-128-CBC. Tables are built once at
// load from the S-box. Correctness is pinned by a FIPS-197 known-answer test
// and the end-to-end R6 crack test.

const sbox = new Uint8Array(256);
const Te0 = new Uint32Array(256);
const Te1 = new Uint32Array(256);
const Te2 = new Uint32Array(256);
const Te3 = new Uint32Array(256);
const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

(function init() {
  // Build the S-box via GF(2^8) log/antilog.
  let p = 1;
  let q = 1;
  do {
    p = (p ^ (p << 1) ^ (p & 0x80 ? 0x11b : 0)) & 0xff;
    q ^= q << 1;
    q ^= q << 2;
    q ^= q << 4;
    q &= 0xff;
    if (q & 0x80) q ^= 0x09;
    q &= 0xff;
    const x = (q ^ ((q << 1) | (q >> 7)) ^ ((q << 2) | (q >> 6)) ^ ((q << 3) | (q >> 5)) ^ ((q << 4) | (q >> 4))) & 0xff;
    sbox[p] = x ^ 0x63;
  } while (p !== 1);
  sbox[0] = 0x63;

  const xtime = (a: number) => ((a << 1) ^ (a & 0x80 ? 0x11b : 0)) & 0xff;
  for (let i = 0; i < 256; i++) {
    const s = sbox[i];
    const s2 = xtime(s);
    const s3 = s2 ^ s;
    Te0[i] = ((s2 << 24) | (s << 16) | (s << 8) | s3) >>> 0;
    Te1[i] = ((s3 << 24) | (s2 << 16) | (s << 8) | s) >>> 0;
    Te2[i] = ((s << 24) | (s3 << 16) | (s2 << 8) | s) >>> 0;
    Te3[i] = ((s << 24) | (s << 16) | (s3 << 8) | s2) >>> 0;
  }
})();

/** Expand a 16-byte key into 44 round-key words (big-endian). */
export function expandKey128(key: Uint8Array): Uint32Array {
  const rk = new Uint32Array(44);
  for (let i = 0; i < 4; i++) {
    rk[i] = ((key[4 * i] << 24) | (key[4 * i + 1] << 16) | (key[4 * i + 2] << 8) | key[4 * i + 3]) >>> 0;
  }
  for (let i = 4; i < 44; i++) {
    let t = rk[i - 1];
    if (i % 4 === 0) {
      t = ((t << 8) | (t >>> 24)) >>> 0; // RotWord
      t =
        ((sbox[(t >>> 24) & 0xff] << 24) |
          (sbox[(t >>> 16) & 0xff] << 16) |
          (sbox[(t >>> 8) & 0xff] << 8) |
          sbox[t & 0xff]) >>>
        0;
      t = (t ^ (RCON[i / 4 - 1] << 24)) >>> 0;
    }
    rk[i] = (rk[i - 4] ^ t) >>> 0;
  }
  return rk;
}

/** Encrypt one 16-byte block (as four words) in place using the round keys. */
function encryptBlock(rk: Uint32Array, s: Uint32Array): void {
  let s0 = (s[0] ^ rk[0]) >>> 0;
  let s1 = (s[1] ^ rk[1]) >>> 0;
  let s2 = (s[2] ^ rk[2]) >>> 0;
  let s3 = (s[3] ^ rk[3]) >>> 0;
  let t0, t1, t2, t3;
  let k = 4;
  for (let round = 0; round < 9; round++) {
    t0 = (Te0[s0 >>> 24] ^ Te1[(s1 >>> 16) & 0xff] ^ Te2[(s2 >>> 8) & 0xff] ^ Te3[s3 & 0xff] ^ rk[k++]) >>> 0;
    t1 = (Te0[s1 >>> 24] ^ Te1[(s2 >>> 16) & 0xff] ^ Te2[(s3 >>> 8) & 0xff] ^ Te3[s0 & 0xff] ^ rk[k++]) >>> 0;
    t2 = (Te0[s2 >>> 24] ^ Te1[(s3 >>> 16) & 0xff] ^ Te2[(s0 >>> 8) & 0xff] ^ Te3[s1 & 0xff] ^ rk[k++]) >>> 0;
    t3 = (Te0[s3 >>> 24] ^ Te1[(s0 >>> 16) & 0xff] ^ Te2[(s1 >>> 8) & 0xff] ^ Te3[s2 & 0xff] ^ rk[k++]) >>> 0;
    s0 = t0; s1 = t1; s2 = t2; s3 = t3;
  }
  // Final round (SubBytes + ShiftRows + AddRoundKey, no MixColumns).
  s[0] = (((sbox[s0 >>> 24] << 24) | (sbox[(s1 >>> 16) & 0xff] << 16) | (sbox[(s2 >>> 8) & 0xff] << 8) | sbox[s3 & 0xff]) ^ rk[k++]) >>> 0;
  s[1] = (((sbox[s1 >>> 24] << 24) | (sbox[(s2 >>> 16) & 0xff] << 16) | (sbox[(s3 >>> 8) & 0xff] << 8) | sbox[s0 & 0xff]) ^ rk[k++]) >>> 0;
  s[2] = (((sbox[s2 >>> 24] << 24) | (sbox[(s3 >>> 16) & 0xff] << 16) | (sbox[(s0 >>> 8) & 0xff] << 8) | sbox[s1 & 0xff]) ^ rk[k++]) >>> 0;
  s[3] = (((sbox[s3 >>> 24] << 24) | (sbox[(s0 >>> 16) & 0xff] << 16) | (sbox[(s1 >>> 8) & 0xff] << 8) | sbox[s2 & 0xff]) ^ rk[k++]) >>> 0;
}

/** AES-128-CBC encrypt `data` (length multiple of 16) in place, no padding. */
export function cbcEncryptInPlace(rk: Uint32Array, iv: Uint8Array, data: Uint8Array): void {
  const block = new Uint32Array(4);
  let p0 = ((iv[0] << 24) | (iv[1] << 16) | (iv[2] << 8) | iv[3]) >>> 0;
  let p1 = ((iv[4] << 24) | (iv[5] << 16) | (iv[6] << 8) | iv[7]) >>> 0;
  let p2 = ((iv[8] << 24) | (iv[9] << 16) | (iv[10] << 8) | iv[11]) >>> 0;
  let p3 = ((iv[12] << 24) | (iv[13] << 16) | (iv[14] << 8) | iv[15]) >>> 0;
  for (let off = 0; off < data.length; off += 16) {
    block[0] = (((data[off] << 24) | (data[off + 1] << 16) | (data[off + 2] << 8) | data[off + 3]) >>> 0) ^ p0;
    block[1] = (((data[off + 4] << 24) | (data[off + 5] << 16) | (data[off + 6] << 8) | data[off + 7]) >>> 0) ^ p1;
    block[2] = (((data[off + 8] << 24) | (data[off + 9] << 16) | (data[off + 10] << 8) | data[off + 11]) >>> 0) ^ p2;
    block[3] = (((data[off + 12] << 24) | (data[off + 13] << 16) | (data[off + 14] << 8) | data[off + 15]) >>> 0) ^ p3;
    encryptBlock(rk, block);
    p0 = block[0]; p1 = block[1]; p2 = block[2]; p3 = block[3];
    data[off] = p0 >>> 24; data[off + 1] = (p0 >>> 16) & 0xff; data[off + 2] = (p0 >>> 8) & 0xff; data[off + 3] = p0 & 0xff;
    data[off + 4] = p1 >>> 24; data[off + 5] = (p1 >>> 16) & 0xff; data[off + 6] = (p1 >>> 8) & 0xff; data[off + 7] = p1 & 0xff;
    data[off + 8] = p2 >>> 24; data[off + 9] = (p2 >>> 16) & 0xff; data[off + 10] = (p2 >>> 8) & 0xff; data[off + 11] = p2 & 0xff;
    data[off + 12] = p3 >>> 24; data[off + 13] = (p3 >>> 16) & 0xff; data[off + 14] = (p3 >>> 8) & 0xff; data[off + 15] = p3 & 0xff;
  }
}
