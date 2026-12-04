/**
 * Bounds how many uploads one server instance processes at once (image decoding and PDF
 * parsing are CPU- and memory-heavy). Up to `concurrency` run; up to `queue` more wait in
 * order; anything beyond is refused at once so the administrator can try again.
 */
export class Limiter {
  #running = 0;
  readonly #waiting: (() => void)[] = [];

  constructor(
    readonly concurrency: number,
    readonly queue: number,
  ) {}

  /** Runs `task` when a slot is free, or returns `{ busy: true }` if the line is full. */
  async run<T>(task: () => Promise<T>): Promise<{ busy: true } | { busy: false; value: T }> {
    if (this.#running >= this.concurrency) {
      if (this.#waiting.length >= this.queue) return { busy: true };
      await new Promise<void>((resolve) => this.#waiting.push(resolve));
    } else {
      this.#running += 1;
    }
    try {
      return { busy: false, value: await task() };
    } finally {
      const next = this.#waiting.shift();
      if (next)
        next(); // the slot passes straight to the next upload
      else this.#running -= 1;
    }
  }
}
