/// <reference lib="webworker" />
// One cracking worker. Handles the dates assigned to it (date-level sharding),
// iterating the shared per-tier candidate generators and testing each.
import { PasswordVerifier } from "./verifier";
import { buildDateList, tier1For, tier2Candidates, tier3Candidates } from "./candidates";
import { WorkerStartMsg, WorkerOutMsg } from "./types";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
// Progress is reported on a time basis so the UI keeps moving regardless of how
// expensive a single guess is (R6/AES-256 guesses are far slower than RC4).
const REPORT_INTERVAL_MS = 150;
// How often to check the clock (cheap mask check every iteration, clock read
// only every CLOCK_CHECK guesses) — small enough that even slow R6 guessing
// updates several times per second.
const CLOCK_CHECK = 128;

function post(msg: WorkerOutMsg) {
  ctx.postMessage(msg);
}

ctx.onmessage = (ev: MessageEvent<WorkerStartMsg>) => {
  const msg = ev.data;
  if (msg.type !== "start") return;

  const verifier = new PasswordVerifier(msg.params);
  const dates = buildDateList(msg.minAgeYears, msg.maxAgeYears, msg.today);
  const filter = { gender: msg.gender, slash: msg.slash };
  let since = 0;
  let counter = 0;
  let lastPost = performance.now();

  for (let di = msg.workerId; di < dates.length; di += msg.workerCount) {
    const d = dates[di];
    const seq =
      msg.tierId === 1
        ? tier1For(d, msg.gender)
        : msg.tierId === 2
          ? tier2Candidates(d, filter)
          : tier3Candidates(d, filter);

    for (const cand of seq) {
      if (verifier.test(cand)) {
        post({ type: "found", password: cand });
        return;
      }
      since++;
      if ((++counter & (CLOCK_CHECK - 1)) === 0) {
        const now = performance.now();
        if (now - lastPost >= REPORT_INTERVAL_MS) {
          post({ type: "progress", tried: since });
          since = 0;
          lastPost = now;
        }
      }
    }
  }

  if (since > 0) post({ type: "progress", tried: since });
  post({ type: "done" });
};
