// Parameters extracted once from the PDF's /Encrypt dictionary and trailer /ID.
// Everything the password verifier needs lives here so candidates can be tested
// without re-parsing the PDF.
export interface EncryptParams {
  v: number; // /V  — algorithm version
  r: number; // /R  — standard security handler revision (2,3,4,5,6)
  keyLengthBytes: number; // derived key length in bytes
  o: Uint8Array; // /O
  u: Uint8Array; // /U
  oe?: Uint8Array; // /OE (R6)
  ue?: Uint8Array; // /UE (R6)
  p: number; // /P  — signed 32-bit permissions flag
  id0: Uint8Array; // first element of trailer /ID (may be empty)
  encryptMetadata: boolean; // /EncryptMetadata
  // Crypt-filter method actually used for strings/streams (R4+). Only matters for
  // real decryption, not for the U-based password check, but we keep it for info.
  cfMethod: "V2" | "AESV2" | "AESV3" | "Identity";
}

// User-selectable search filters (all default to the broadest "try everything").
export type Gender = "male" | "female" | "both";
export type SlashMode = "with" | "without" | "both"; // rodné číslo "/" variants
export type SearchScope = "date" | "rodne" | "both"; // date-only / rodné číslo / both

export interface SearchFilter {
  gender: Gender;
  slash: SlashMode;
}

export interface SearchSettings {
  scope: SearchScope;
  gender: Gender;
  slash: SlashMode;
  minAge: number;
  maxAge: number;
}

export type CrackStatus =
  | "idle"
  | "parsing"
  | "not-encrypted" // no user password needed (plain or owner-only)
  | "cracking"
  | "found"
  | "not-found"
  | "unsupported"
  | "error"
  | "cancelled";

export interface Progress {
  tried: number;
  total: number; // planned total for the active plan (estimate)
  tier: number; // 1,2,3
  tierLabel: string;
  ratePerSec: number;
  elapsedMs: number;
}

// Messages between the controller and the workers.
export interface WorkerStartMsg {
  type: "start";
  params: EncryptParams;
  // Date-level sharding: this worker handles dates where dateIndex % workerCount === workerId.
  workerId: number;
  workerCount: number;
  tierId: number;
  // Options so the worker rebuilds the exact same candidate sequence.
  minAgeYears: number;
  maxAgeYears: number;
  today: number; // epoch ms, so all workers agree on "now"
  deepSuffix: boolean;
  gender: Gender; // which rodné-číslo month forms to try
  slash: SlashMode; // whether to try the "/" variants
}

export interface WorkerProgressMsg {
  type: "progress";
  tried: number; // incremental count since last message
}

export interface WorkerFoundMsg {
  type: "found";
  password: string;
}

export interface WorkerDoneMsg {
  type: "done"; // exhausted its range without a hit
}

export type WorkerOutMsg = WorkerProgressMsg | WorkerFoundMsg | WorkerDoneMsg;
