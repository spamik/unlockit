/// <reference lib="webworker" />
// One cracking worker. Handles the dates assigned to it (date-level sharding),
// iterating the shared per-tier candidate generators and testing each.
import { PasswordVerifier } from "./verifier";
import { buildDateList, tier1For, tier2Candidates, tier3Candidates } from "./candidates";
import { WorkerStartMsg, WorkerOutMsg } from "./types";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const REPORT_EVERY = 20000;

function post(msg: WorkerOutMsg) {
  ctx.postMessage(msg);
}

ctx.onmessage = (ev: MessageEvent<WorkerStartMsg>) => {
  const msg = ev.data;
  if (msg.type !== "start") return;

  const verifier = new PasswordVerifier(msg.params);
  const dates = buildDateList(msg.minAgeYears, msg.maxAgeYears, msg.today);
  let since = 0;

  for (let di = msg.workerId; di < dates.length; di += msg.workerCount) {
    const d = dates[di];
    const seq =
      msg.tierId === 1 ? tier1For(d) : msg.tierId === 2 ? tier2Candidates(d) : tier3Candidates(d);

    for (const cand of seq) {
      if (verifier.test(cand)) {
        post({ type: "found", password: cand });
        return;
      }
      if (++since >= REPORT_EVERY) {
        post({ type: "progress", tried: since });
        since = 0;
      }
    }
  }

  if (since > 0) post({ type: "progress", tried: since });
  post({ type: "done" });
};
