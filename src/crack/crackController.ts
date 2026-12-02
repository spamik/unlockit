// Orchestrates the tiered, parallel search across Web Workers (main thread).
import {
  EncryptParams,
  Gender,
  Progress,
  SearchFilter,
  SearchScope,
  SlashMode,
  WorkerOutMsg,
  WorkerStartMsg,
} from "./types";
import {
  buildDateList,
  countTier1,
  countTier2,
  countTier3,
} from "./candidates";
import { PasswordVerifier } from "./verifier";

export interface CrackOptions {
  minAgeYears: number;
  maxAgeYears: number;
  deepSuffix: boolean;
  scope: SearchScope;
  gender: Gender;
  slash: SlashMode;
  maxWorkers?: number;
}

export interface CrackCallbacks {
  onProgress: (p: Progress) => void;
  onTierStart?: (tier: number, label: string, total: number) => void;
}

const TIER_LABELS: Record<number, string> = {
  1: "Datum narození",
  2: "Rodné číslo (s kontrolní číslicí)",
  3: "Důkladné hledání (všechny přípony)",
};

export class Cracker {
  private workers: Worker[] = [];
  private cancelled = false;

  cancel(): void {
    this.cancelled = true;
    this.terminateAll();
  }

  private terminateAll(): void {
    for (const w of this.workers) w.terminate();
    this.workers = [];
  }

  async run(
    params: EncryptParams,
    opts: CrackOptions,
    cb: CrackCallbacks,
  ): Promise<string | null> {
    const today = Date.now();

    // Tier 0: empty user password (owner-only / no user password).
    const verifier = new PasswordVerifier(params);
    if (verifier.test("")) return "";

    const dates = buildDateList(opts.minAgeYears, opts.maxAgeYears, today);
    const filter: SearchFilter = { gender: opts.gender, slash: opts.slash };
    const tiers: { id: number; total: number }[] = [];
    if (opts.scope === "date" || opts.scope === "both") {
      tiers.push({ id: 1, total: countTier1(dates, opts.gender) });
    }
    if (opts.scope === "rodne" || opts.scope === "both") {
      tiers.push({ id: 2, total: countTier2(dates, filter) });
      if (opts.deepSuffix) tiers.push({ id: 3, total: countTier3(dates, filter) });
    }

    const workerCount = Math.max(
      1,
      Math.min(opts.maxWorkers ?? 16, navigator.hardwareConcurrency || 4),
    );

    for (const tier of tiers) {
      if (this.cancelled) return null;
      cb.onTierStart?.(tier.id, TIER_LABELS[tier.id], tier.total);
      const found = await this.runTier(params, opts, today, workerCount, tier, cb);
      if (found !== null) {
        this.terminateAll();
        return found;
      }
    }
    return null;
  }

  private runTier(
    params: EncryptParams,
    opts: CrackOptions,
    today: number,
    workerCount: number,
    tier: { id: number; total: number },
    cb: CrackCallbacks,
  ): Promise<string | null> {
    return new Promise<string | null>((resolve) => {
      let tried = 0;
      let remaining = workerCount;
      let settled = false;
      const startedAt = performance.now();
      this.workers = [];

      const finish = (result: string | null) => {
        if (settled) return;
        settled = true;
        for (const w of this.workers) w.terminate();
        this.workers = [];
        resolve(result);
      };

      for (let id = 0; id < workerCount; id++) {
        const worker = new Worker(new URL("./cracker.worker.ts", import.meta.url), {
          type: "module",
        });
        this.workers.push(worker);

        worker.onmessage = (ev: MessageEvent<WorkerOutMsg>) => {
          const msg = ev.data;
          if (msg.type === "progress") {
            tried += msg.tried;
            const elapsedMs = performance.now() - startedAt;
            cb.onProgress({
              tried,
              total: tier.total,
              tier: tier.id,
              tierLabel: TIER_LABELS[tier.id],
              ratePerSec: elapsedMs > 0 ? (tried / elapsedMs) * 1000 : 0,
              elapsedMs,
            });
          } else if (msg.type === "found") {
            finish(msg.password);
          } else if (msg.type === "done") {
            remaining--;
            if (remaining === 0) finish(null);
          }
        };
        worker.onerror = () => {
          remaining--;
          if (remaining === 0) finish(null);
        };

        const startMsg: WorkerStartMsg = {
          type: "start",
          params,
          workerId: id,
          workerCount,
          tierId: tier.id,
          minAgeYears: opts.minAgeYears,
          maxAgeYears: opts.maxAgeYears,
          today,
          deepSuffix: opts.deepSuffix,
          gender: opts.gender,
          slash: opts.slash,
        };
        worker.postMessage(startMsg);
      }
    });
  }
}
