// Deterministic candidate plan. The same (minAge, maxAge, today) always yields
// the same date list, so every worker agrees on indexing and sharding.
//
// Tiers (most-likely / cheapest first):
//   1  date-only passwords (instant)
//   2  rodné číslo, checksum-aware (4-digit valid + 3-digit), ± "/"  (default)
//   3  deep: full 0000–9999 suffixes + 8-digit-year bases  (opt-in)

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

/** Tier 1 — five date-only forms. */
export function tier1For(d: DateInfo): string[] {
  return [
    d.yyyy + d.mm + d.dd, // YYYYMMDD
    d.dd + d.mm + d.yyyy, // DDMMYYYY
    d.dd + "." + d.mm + "." + d.yyyy, // DD.MM.YYYY
    d.yy + d.mm + d.dd, // YYMMDD (muži)
    d.yy + pad2(d.m + 50) + d.dd, // YY(MM+50)DD (ženy)
  ];
}

/** 6-digit rodné-číslo date bases: muž, žena (+50) and, from 2004 on, the
 *  overflow months +20 / +70 used when a day's serials are exhausted. */
export function bases6For(d: DateInfo): string[] {
  const out = [d.yy + d.mm + d.dd, d.yy + pad2(d.m + 50) + d.dd];
  if (d.y >= 2004) {
    out.push(d.yy + pad2(d.m + 20) + d.dd, d.yy + pad2(d.m + 70) + d.dd);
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

/** Tier 2 — rodné číslo: checksum-valid 4-digit suffixes first (the real modern
 *  form), then all 3-digit suffixes, each with and without the "/". */
export function* tier2Candidates(d: DateInfo): Generator<string> {
  for (const b of bases6For(d)) {
    const bn = parseInt(b, 10);
    for (let s = firstValid4(bn); s <= 9999; s += 11) {
      const ss = pad4(s);
      yield b + ss;
      yield b + "/" + ss;
    }
    for (let s = 0; s <= 999; s++) {
      const ss = pad3(s);
      yield b + ss;
      yield b + "/" + ss;
    }
  }
}

/** Tier 3 — deep: every 4-digit suffix not already covered by tier 2, plus the
 *  8-digit-year bases with 3- and 4-digit suffixes. */
export function* tier3Candidates(d: DateInfo): Generator<string> {
  for (const b of bases6For(d)) {
    const bn = parseInt(b, 10);
    for (let s = 0; s <= 9999; s++) {
      if ((bn * 10000 + s) % 11 === 0) continue;
      const ss = pad4(s);
      yield b + ss;
      yield b + "/" + ss;
    }
  }
  const b8 = base8For(d);
  for (let s = 0; s <= 999; s++) {
    const ss = pad3(s);
    yield b8 + ss;
    yield b8 + "/" + ss;
  }
  for (let s = 0; s <= 9999; s++) {
    const ss = pad4(s);
    yield b8 + ss;
    yield b8 + "/" + ss;
  }
}

export function countTier1(list: DateInfo[]): number {
  return list.length * 5;
}

export function countTier2(list: DateInfo[]): number {
  let total = 0;
  for (const d of list) {
    for (const b of bases6For(d)) {
      const v4 = valid4Count(parseInt(b, 10));
      total += 2 * v4 + 2 * 1000; // ±"/" for valid 4-digit and all 3-digit
    }
  }
  return total;
}

export function countTier3(list: DateInfo[]): number {
  let total = 0;
  for (const d of list) {
    for (const b of bases6For(d)) {
      const v4 = valid4Count(parseInt(b, 10));
      total += 2 * (10000 - v4); // the 4-digit suffixes NOT already tried in tier 2
    }
    // 8-digit-year base: all 3- and 4-digit suffixes, ±"/"
    total += 2 * 1000 + 2 * 10000;
  }
  return total;
}
