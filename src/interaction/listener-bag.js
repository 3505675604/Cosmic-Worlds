export class ListenerBag {
  #listeners = new Set();
  #disposed = false;

  get size() {
    return this.#listeners.size;
  }

  add(target, type, listener, options) {
    if (this.#disposed || !target?.addEventListener || typeof listener !== 'function') {
      return () => {};
    }

    const entry = { target, type, listener, options, active: true };
    target.addEventListener(type, listener, options);
    this.#listeners.add(entry);

    return () => this.#remove(entry);
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const entry of [...this.#listeners]) this.#remove(entry);
  }

  #remove(entry) {
    if (!entry.active) return;
    entry.active = false;
    this.#listeners.delete(entry);
    entry.target.removeEventListener(entry.type, entry.listener, entry.options);
  }
}
