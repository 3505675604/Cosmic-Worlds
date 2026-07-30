import { normalizeSearchText, buildSearchText } from '../lib/search.js';

function recordFor(object, pointIndex = -1, entry = null) {
  const info = entry?.hoverInfo || object?.userData?.hoverInfo || {};
  const id = entry?.id || info.id || object?.userData?.id || object?.uuid || '';
  return {
    object,
    pointIndex,
    identity: `${object?.uuid || id}:${pointIndex}`,
    id,
    info,
    searchText: entry?.searchText || object?.userData?.searchText || buildSearchText(info)
  };
}

export class SearchController {
  #targets = [];
  #records = [];
  #focus;
  #matches = [];
  #disposed = false;

  constructor({ targets = [], focus } = {}) {
    this.#focus = focus;
    this.setTargets(targets);
  }

  setTargets(targets = []) {
    if (this.#disposed) return;
    this.reset();
    this.#targets = [...targets];
    this.#records = [];
    for (const object of this.#targets) {
      const named = object?.userData?.namedParticles;
      if (Array.isArray(named)) {
        const ordered = [...named].sort((left, right) => (left.pointIndex ?? 0) - (right.pointIndex ?? 0));
        for (const entry of ordered) this.#records.push(recordFor(object, entry.pointIndex, entry));
      } else this.#records.push(recordFor(object));
    }
  }

  search(query, focusFirst = false) {
    this.reset();
    if (this.#disposed) return [];
    const normalized = normalizeSearchText(query);
    if (!normalized) return [];
    this.#matches = this.#records.filter((record) => normalizeSearchText(record.searchText).includes(normalized));
    for (const result of this.#matches) result.object.userData.searchMatch = true;
    if (focusFirst && this.#matches[0]) this.#focus?.(this.#matches[0]);
    return [...this.#matches];
  }

  reset() {
    for (const result of this.#matches) {
      if (result.object?.userData) result.object.userData.searchMatch = false;
    }
    this.#matches = [];
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.reset();
    this.#targets = [];
    this.#records = [];
  }
}
