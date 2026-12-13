/**
 * Autosave controller (Phase 3 M3). Plain TypeScript, no React, so its rules are unit-tested
 * with fake timers (autosave.test.ts).
 *
 * Rules:
 * - A change schedules a save 1 s after typing stops, or after 5 s of continuous typing.
 * - One save at a time. Changes made during a save are saved right after it.
 * - Every save sends the version it last saw (optimistic concurrency). A conflict stops
 *   autosaving until the author chooses what to keep; nothing is ever overwritten silently.
 * - A network failure means "offline": retried when the browser is back online and every
 *   10 s. A server-side failure means "save failed": retried with back-off (5 s … 60 s) and
 *   on request. Either way the text stays in the editor and in the local recovery copy.
 * - Closing the editor (an in-app link, OI-43) sends any unsaved change once, best effort,
 *   with the text as it was at that moment; a conflict is never overwritten by it.
 */

export type SaveMode = "autosave" | "manual" | "overwrite";

export type SaveResult =
  | { kind: "saved"; version: number; savedAt: string }
  | { kind: "conflict"; version: number; savedAt: string }
  | { kind: "error"; message: string; retry: boolean };

export type AutosaveState =
  | { kind: "idle"; savedAt: string | null }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved"; savedAt: string }
  | { kind: "offline" }
  | { kind: "conflict"; serverVersion: number; serverSavedAt: string }
  | { kind: "error"; message: string };

export type AutosaveDeps = {
  /**
   * Sends the text: the editor's current text, or `content` when given (the text captured when
   * the editor closed). May throw on a network failure.
   */
  save: (mode: SaveMode, expectedVersion: number, content?: unknown) => Promise<SaveResult>;
  /** The editor's text now, for the final save when it closes (OI-43). */
  capture?: () => unknown;
  onState: (state: AutosaveState) => void;
  /** Called after a successful save that covered every change up to `seq`. */
  onSaved?: (seq: number, version: number) => void;
  isOnline?: () => boolean;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
};

export const AUTOSAVE_TIMING = {
  idleMs: 1_000,
  maxWaitMs: 5_000,
  offlineRetryMs: 10_000,
  errorRetryMs: [5_000, 10_000, 20_000, 40_000, 60_000],
} as const;

export class AutosaveController {
  private version: number;
  private seq = 0;
  private savedSeq = 0;
  private inFlight = false;
  private inFlightSeq = 0;
  /** Text captured at close, to send once the save in flight has returned its version. */
  private closingContent: { content: unknown } | null = null;
  private flightWaiters: Array<() => void> = [];
  private queued: SaveMode | null = null;
  private idleTimer: unknown = null;
  private maxTimer: unknown = null;
  private retryTimer: unknown = null;
  private errorAttempts = 0;
  private state: AutosaveState;
  private disposed = false;
  private readonly setTimer: (callback: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;

  constructor(
    private readonly deps: AutosaveDeps,
    initialVersion: number,
  ) {
    this.version = initialVersion;
    this.setTimer = deps.setTimer ?? ((callback, ms) => setTimeout(callback, ms));
    this.clearTimer =
      deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
    this.state = { kind: "idle", savedAt: null };
  }

  get currentVersion(): number {
    return this.version;
  }

  get currentSeq(): number {
    return this.seq;
  }

  get hasUnsavedChanges(): boolean {
    return this.seq !== this.savedSeq || this.state.kind === "conflict";
  }

  get currentState(): AutosaveState {
    return this.state;
  }

  /** The text changed. Returns the change's sequence number. */
  change(): number {
    this.seq += 1;
    if (this.state.kind === "conflict") return this.seq; // waits for the author's choice
    if (this.state.kind !== "offline" && this.state.kind !== "error" && !this.inFlight) {
      this.setState({ kind: "dirty" });
    }
    this.clear("idle");
    this.idleTimer = this.setTimer(() => this.run("autosave"), AUTOSAVE_TIMING.idleMs);
    this.maxTimer ??= this.setTimer(() => this.run("autosave"), AUTOSAVE_TIMING.maxWaitMs);
    return this.seq;
  }

  /** Save now (the Save button or Ctrl/⌘+S). Also records a revision on the server. */
  saveNow(): void {
    if (this.state.kind === "conflict") return;
    void this.run("manual");
  }

  /** Retry immediately (Retry button, or the browser came back online). */
  retry(): void {
    if (this.state.kind === "conflict") return;
    if (this.seq === this.savedSeq && this.state.kind !== "error") return;
    this.errorAttempts = 0;
    void this.run("autosave");
  }

  /** Conflict resolved by keeping this window's text: overwrite, keeping the other copy. */
  keepMine(): void {
    if (this.state.kind !== "conflict") return;
    this.version = this.state.serverVersion;
    this.setState({ kind: "dirty" });
    void this.run("overwrite");
  }

  /**
   * The editor now shows text that matches the server at `version` (conflict resolved by
   * taking the saved text, a revision was restored, or the page loaded).
   */
  reset(version: number, savedAt: string | null): void {
    this.clear("all");
    this.version = version;
    this.savedSeq = this.seq;
    this.queued = null;
    this.errorAttempts = 0;
    this.setState(savedAt ? { kind: "saved", savedAt } : { kind: "idle", savedAt: null });
  }

  /** Text was replaced from a recovery copy based on `version`: it needs saving. */
  adopt(version: number): void {
    this.version = version;
    this.change();
  }

  dispose(): void {
    this.disposed = true;
    this.clear("all");
  }

  /**
   * The editor is going away without unloading the page (OI-43: an in-app link). A browser
   * warns before unloading a page with unsaved text, but not before client-side navigation,
   * and disposing would cancel the pending autosave. Unsaved changes are sent once, with the
   * text captured now and the version last seen; nothing waits for the answer. A refused
   * (conflicting) final save writes nothing, and the local recovery copy still holds the text.
   */
  close(): void {
    if (this.disposed) return;
    const unsaved = this.seq !== this.savedSeq && this.state.kind !== "conflict";
    const coveredByFlight = this.inFlight && this.seq === this.inFlightSeq;
    const content = unsaved && !coveredByFlight ? this.deps.capture?.() : undefined;
    this.dispose();
    if (!unsaved || coveredByFlight) return;
    if (this.inFlight) {
      this.closingContent = { content };
      return;
    }
    this.deps.save("autosave", this.version, content).catch(() => undefined);
  }

  private async run(mode: SaveMode): Promise<void> {
    if (this.disposed) return;
    if (this.inFlight) {
      if (mode !== "autosave" || this.queued === null) this.queued = mode;
      return;
    }
    if (this.state.kind === "conflict" && mode !== "overwrite") return;
    if (mode === "autosave" && this.seq === this.savedSeq) {
      this.clear("all");
      return;
    }

    this.clear("all");
    const seq = this.seq;
    this.inFlight = true;
    this.inFlightSeq = seq;
    this.setState({ kind: "saving" });

    let result: SaveResult | "offline";
    try {
      result = await this.deps.save(mode, this.version);
    } catch {
      result = "offline";
    }
    this.inFlight = false;
    for (const wake of this.flightWaiters.splice(0)) wake();
    if (this.disposed) {
      // Closed while this save was in flight, with later changes: send them now (OI-43).
      const closing = this.closingContent;
      this.closingContent = null;
      if (closing && result !== "offline" && result.kind === "saved") {
        this.deps.save("autosave", result.version, closing.content).catch(() => undefined);
      }
      return;
    }

    if (result === "offline" && (this.deps.isOnline?.() ?? true)) {
      // The request failed although the browser reports a connection: treat as a failure.
      result = { kind: "error", message: "The server could not be reached.", retry: true };
    }

    if (result === "offline") {
      this.setState({ kind: "offline" });
      this.retryTimer = this.setTimer(() => this.retry(), AUTOSAVE_TIMING.offlineRetryMs);
    } else if (result.kind === "saved") {
      this.version = result.version;
      this.savedSeq = Math.max(this.savedSeq, seq);
      this.errorAttempts = 0;
      this.deps.onSaved?.(seq, result.version);
      if (this.seq !== seq) {
        this.setState({ kind: "dirty" });
        this.idleTimer = this.setTimer(() => this.run("autosave"), AUTOSAVE_TIMING.idleMs);
      } else {
        this.setState({ kind: "saved", savedAt: result.savedAt });
      }
    } else if (result.kind === "conflict") {
      this.queued = null;
      this.setState({
        kind: "conflict",
        serverVersion: result.version,
        serverSavedAt: result.savedAt,
      });
      return;
    } else {
      this.setState({ kind: "error", message: result.message });
      if (result.retry) {
        const delays = AUTOSAVE_TIMING.errorRetryMs;
        const delay = delays[Math.min(this.errorAttempts, delays.length - 1)]!;
        this.errorAttempts += 1;
        this.retryTimer = this.setTimer(() => void this.run("autosave"), delay);
      }
    }

    const queued = this.queued;
    this.queued = null;
    if (queued && this.state.kind !== "offline" && this.state.kind !== "error") {
      void this.run(queued);
    }
  }

  /**
   * Before signing out (OI-43 R3): save any unsaved text now and resolve once it is stored
   * (true) or cannot be (false: offline, refused, or a conflict awaiting the author's choice).
   * Waits for a save already in flight first. Never overwrites a conflict.
   */
  async flush(): Promise<boolean> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (this.inFlight) {
        await new Promise<void>((wake) => this.flightWaiters.push(wake));
        continue;
      }
      if (this.disposed || this.state.kind === "conflict") break;
      if (this.seq === this.savedSeq) return true;
      await this.run("autosave");
      if (this.state.kind === "offline" || this.state.kind === "error") break;
    }
    return !this.inFlight && this.seq === this.savedSeq;
  }

  private clear(which: "idle" | "all") {
    if (this.idleTimer !== null) this.clearTimer(this.idleTimer);
    this.idleTimer = null;
    if (which === "all") {
      if (this.maxTimer !== null) this.clearTimer(this.maxTimer);
      if (this.retryTimer !== null) this.clearTimer(this.retryTimer);
      this.maxTimer = null;
      this.retryTimer = null;
    }
  }

  private setState(state: AutosaveState) {
    this.state = state;
    this.deps.onState(state);
  }
}
