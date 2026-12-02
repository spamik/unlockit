// Deterministic candidate plan. The same (minAge, maxAge, today) always yields
// the same date list, so every worker agrees on indexing and sharding.
//
// Tiers (most-likely / cheapest first):
//   1  date-only passwords (instant)
//   2  rodné číslo, checksum-aware (4-digit valid + 3-digit), ± "/"  (default)
//   3  deep: full 0000–9999 suffixes + 8-digit-year bases  (opt-in)
//
// The gender and slash filters narrow the plan when the user supplies them; the
// defaults ("both"/"both") reproduce the original "try everything" behaviour.
import { Gender, SlashMode, SearchFilter } from "./types";

export interface DateInfo {
  y: number;
  m: number;
  d: number;
  yyyy: string;
  mm: string;
  dd: string;
  yy: string;
}

export function pad2(n: number): string {
  return n < 10 ? "0" + n : "" + n;
}
export function pad3(n: number): string {
  return n < 10 ? "00" + n : n < 100 ? "0" + n : "" + n;
}
export function pad4(n: number): string {
  return n < 10 ? "000" + n : n < 100 ? "00" + n : n < 1000 ? "0" + n : "" + n;
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

export function buildDateList(minAge: number, maxAge: number, todayMs: number): DateInfo[] {
  const curYear = new Date(todayMs).getFullYear();
  const firstYear = curYear - maxAge;
  const lastYear = curYear - minAge;
  const list: DateInfo[] = [];
  for (let y = firstYear; y <= lastYear; y++) {
    const yy = pad2(y % 100);
    const yyyy = "" + y;
    for (let m = 1; m <= 12; m++) {
      const mm = pad2(m);
      const dim = daysInMonth(y, m);
      for (let d = 1; d <= dim; d++) {
        list.push({ y, m, d, yyyy, mm, dd: pad2(d), yy });
      }
    }
  }
  return list;
}

const wantMale = (g: Gender) => g === "male" || g === "both";
const wantFemale = (g: Gender) => g === "female" || g === "both";

/** Tier 1 — date-only forms. The three calendar forms are gender-neutral; the
 *  6-digit rodné-číslo date head is male (MM) or female (MM+50). */
export function tier1For(d: DateInfo, gender: Gender = "both"): string[] {
  const out = [
    d.yyyy + d.mm + d.dd, // YYYYMMDD
    d.dd + d.mm + d.yyyy, // DDMMYYYY
    d.dd + "." + d.mm + "." + d.yyyy, // DD.MM.YYYY
  ];
  if (wantMale(gender)) out.push(d.yy + d.mm + d.dd); // YYMMDD (muži)
  if (wantFemale(gender)) out.push(d.yy + pad2(d.m + 50) + d.dd); // YY(MM+50)DD (ženy)
  return out;
}

/** 6-digit rodné-číslo date bases, filtered by gender: muž (MM), žena (+50) and,
 *  from 2004 on, the overflow months +20 (muž) / +70 (žena) used when a day's
 *  serials are exhausted. */
export function bases6For(d: DateInfo, gender: Gender = "both"): string[] {
  const out: string[] = [];
  if (wantMale(gender)) {
    out.push(d.yy + d.mm + d.dd);
    if (d.y >= 2004) out.push(d.yy + pad2(d.m + 20) + d.dd);
  }
  if (wantFemale(gender)) {
    out.push(d.yy + pad2(d.m + 50) + d.dd);
    if (d.y >= 2004) out.push(d.yy + pad2(d.m + 70) + d.dd);
  }
  return out;
}

export function base8For(d: DateInfo): string {
  return d.yyyy + d.mm + d.dd;
}

/** Smallest 4-digit suffix making the 10-digit rodné číslo divisible by 11. */
export function firstValid4(base6num: number): number {
  return (11 - ((base6num * 10000) % 11)) % 11;
}

/** How many suffixes in 0000–9999 satisfy the mod-11 rule for this base. */
export function valid4Count(base6num: number): number {
  const r = firstValid4(base6num);
  return r > 9999 ? 0 : Math.floor((9999 - r) / 11) + 1;
}

// Per-date candidate sequences. These are the single source of truth for the
// search order; the worker iterates them and the tests assert against them.

const DEFAULT_FILTER: SearchFilter = { gender: "both", slash: "both" };

const wantPlain = (s: SlashMode) => s === "without" || s === "both";
const wantSlash = (s: SlashMode) => s === "with" || s === "both";
/** How many "/" variants (0, 1 or 2) a slash mode yields per suffix. */
function slashMul(s: SlashMode): number {
  return s === "both" ? 2 : 1;
}

/** Tier 2 — rodné číslo: checksum-valid 4-digit suffixes first (the real modern
 *  form), then all 3-digit suffixes, in the requested "/" variants. */
export function* tier2Candidates(d: DateInfo, f: SearchFilter = DEFAULT_FILTER): Generator<string> {
  for (const b of bases6For(d, f.gender)) {
    const bn = parseInt(b, 10);
    for (let s = firstValid4(bn); s <= 9999; s += 11) {
      const ss = pad4(s);
      if (wantPlain(f.slash)) yield b + ss;
      if (wantSlash(f.slash)) yield b + "/" + ss;
    }
    for (let s = 0; s <= 999; s++) {
      const ss = pad3(s);
      if (wantPlain(f.slash)) yield b + ss;
      if (wantSlash(f.slash)) yield b + "/" + ss;
    }
  }
}

/** Tier 3 — deep: every 4-digit suffix not already covered by tier 2, plus the
 *  8-digit-year bases with 3- and 4-digit suffixes. */
export function* tier3Candidates(d: DateInfo, f: SearchFilter = DEFAULT_FILTER): Generator<string> {
  for (const b of bases6For(d, f.gender)) {
    const bn = parseInt(b, 10);
    for (let s = 0; s <= 9999; s++) {
      if ((bn * 10000 + s) % 11 === 0) continue;
      const ss = pad4(s);
      if (wantPlain(f.slash)) yield b + ss;
      if (wantSlash(f.slash)) yield b + "/" + ss;
    }
  }
  const b8 = base8For(d);
  for (let s = 0; s <= 999; s++) {
    const ss = pad3(s);
    if (wantPlain(f.slash)) yield b8 + ss;
    if (wantSlash(f.slash)) yield b8 + "/" + ss;
  }
  for (let s = 0; s <= 9999; s++) {
    const ss = pad4(s);
    if (wantPlain(f.slash)) yield b8 + ss;
    if (wantSlash(f.slash)) yield b8 + "/" + ss;
  }
}

export function countTier1(list: DateInfo[], gender: Gender = "both"): number {
  const perDate = 3 + (gender === "both" ? 2 : 1); // 3 calendar forms + 1–2 RČ heads
  return list.length * perDate;
}

export function countTier2(list: DateInfo[], f: SearchFilter = DEFAULT_FILTER): number {
  const mul = slashMul(f.slash);
  let total = 0;
  for (const d of list) {
    for (const b of bases6For(d, f.gender)) {
      const v4 = valid4Count(parseInt(b, 10));
      total += mul * (v4 + 1000); // valid 4-digit + all 3-digit, × "/" variants
    }
  }
  return total;
}

export function countTier3(list: DateInfo[], f: SearchFilter = DEFAULT_FILTER): number {
  const mul = slashMul(f.slash);
  let total = 0;
  for (const d of list) {
    for (const b of bases6For(d, f.gender)) {
      const v4 = valid4Count(parseInt(b, 10));
      total += mul * (10000 - v4); // the 4-digit suffixes NOT already tried in tier 2
    }
    // 8-digit-year base: all 3- and 4-digit suffixes
    total += mul * (1000 + 10000);
  }
  return total;
}
