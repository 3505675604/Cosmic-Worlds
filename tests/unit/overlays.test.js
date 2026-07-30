import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOverlays } from '../../src/ui/overlays.js';

function classList() {
  const values = new Set();
  return {
    add: vi.fn((value) => values.add(value)),
    remove: vi.fn((value) => values.delete(value)),
    toggle: vi.fn((value, force) => {
      const next = force === undefined ? !values.has(value) : Boolean(force);
      if (next) values.add(value);
      else values.delete(value);
      return next;
    }),
    contains: (value) => values.has(value)
  };
}

function element() {
  const listeners = new Map();
  const properties = new Map();
  return {
    value: '',
    textContent: '',
    classList: classList(),
    style: {
      display: '',
      left: '',
      top: '',
      setProperty: vi.fn((key, value) => properties.set(key, value)),
      getPropertyValue: (key) => properties.get(key)
    },
    addEventListener: vi.fn((type, listener) => {
      const bucket = listeners.get(type) || new Set();
      bucket.add(listener);
      listeners.set(type, bucket);
    }),
    removeEventListener: vi.fn((type, listener) => listeners.get(type)?.delete(listener)),
    dispatch(type, event = {}) {
      for (const listener of [...(listeners.get(type) || [])]) listener(event);
    }
  };
}

function fixture() {
  const nodes = {
    loadingScreen: element(),
    searchInput: element(),
    hoverPreview: element(),
    hoverKicker: element(),
    hoverTitle: element(),
    hoverPlace: element(),
    probeCursor: element()
  };
  const loadingText = element();
  nodes.loadingScreen.querySelector = vi.fn(() => loadingText);
  nodes.hoverPreview.getBoundingClientRect = vi.fn(() => ({
    width: 100,
    height: 60
  }));
  const timerWindow = {
    innerWidth: 300,
    innerHeight: 200,
    setTimeout: vi.fn((callback, delay) => globalThis.setTimeout(callback, delay)),
    clearTimeout: vi.fn((id) => globalThis.clearTimeout(id))
  };
  const documentLike = {
    body: element(),
    documentElement: { clientWidth: 300, clientHeight: 200 },
    defaultView: timerWindow,
    getElementById: vi.fn((id) => nodes[id] || null)
  };
  return { documentLike, loadingText, nodes, timerWindow };
}

describe('createOverlays', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('writes exact loading and error text and controls the done state', () => {
    const { documentLike, loadingText, nodes } = fixture();
    const overlays = createOverlays(documentLike);

    overlays.setLoadingProgress(0.426);
    expect(loadingText.textContent).toBe('正在载入真实天体... 43%');
    overlays.completeLoading();
    expect(nodes.loadingScreen.classList.contains('done')).toBe(true);
    overlays.showError('纹理缺失');
    expect(loadingText.textContent).toBe('加载失败：纹理缺失');
    expect(nodes.loadingScreen.classList.contains('done')).toBe(false);
  });

  it('validates every required overlay node before renderer allocation', () => {
    const complete = fixture();
    const overlays = createOverlays(complete.documentLike);
    expect(() => overlays.assertReady()).not.toThrow();

    const missing = fixture();
    missing.documentLike.getElementById = vi.fn((id) =>
      id === 'hoverPlace' ? null : missing.nodes[id] || null
    );
    const incomplete = createOverlays(missing.documentLike);

    expect(() => incomplete.assertReady()).toThrow(
      'Missing required universe DOM nodes: hoverPlace'
    );
  });

  it('positions hover content in the viewport and only measures changed pointer/content', () => {
    const { documentLike, nodes } = fixture();
    const overlays = createOverlays(documentLike);
    const info = { kicker: '恒星', title: 'Sirius', detail: '8.6 光年' };

    overlays.showHover(info, { x: 290, y: 190 });
    expect(nodes.hoverKicker.textContent).toBe('恒星');
    expect(nodes.hoverTitle.textContent).toBe('Sirius');
    expect(nodes.hoverPlace.textContent).toBe('8.6 光年');
    expect(nodes.hoverPreview.style.display).toBe('block');
    expect(nodes.hoverPreview.style.left).toBe('188px');
    expect(nodes.hoverPreview.style.top).toBe('128px');
    expect(nodes.hoverPreview.getBoundingClientRect).toHaveBeenCalledTimes(1);

    overlays.showHover({ ...info }, { x: 290, y: 190 });
    expect(nodes.hoverPreview.getBoundingClientRect).toHaveBeenCalledTimes(1);
    overlays.showHover(info, { x: 100, y: 80 });
    expect(nodes.hoverPreview.getBoundingClientRect).toHaveBeenCalledTimes(2);
    overlays.showHover({ ...info, detail: 'new' }, { x: 100, y: 80 });
    expect(nodes.hoverPreview.getBoundingClientRect).toHaveBeenCalledTimes(3);
    overlays.hideHover();
    expect(nodes.hoverPreview.style.display).toBe('none');
  });

  it('updates probe coordinates/classes and delays touch hiding with one owned timer', () => {
    const { documentLike, nodes, timerWindow } = fixture();
    const overlays = createOverlays(documentLike);

    overlays.setProbeState({
      x: 44,
      y: 55,
      visible: true,
      hovering: true,
      dragging: true,
      touching: true
    });
    expect(nodes.probeCursor.style.getPropertyValue('--probe-x')).toBe('44px');
    expect(nodes.probeCursor.style.getPropertyValue('--probe-y')).toBe('55px');
    for (const name of ['is-visible', 'is-hovering', 'is-dragging', 'is-touching']) {
      expect(nodes.probeCursor.classList.contains(name)).toBe(true);
    }

    overlays.setProbeState({ visible: false, touching: false });
    expect(nodes.probeCursor.classList.contains('is-visible')).toBe(true);
    expect(nodes.probeCursor.classList.contains('is-touching')).toBe(true);
    expect(timerWindow.setTimeout).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(719);
    expect(nodes.probeCursor.classList.contains('is-visible')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(nodes.probeCursor.classList.contains('is-visible')).toBe(false);
    expect(nodes.probeCursor.classList.contains('is-touching')).toBe(false);
  });

  it('toggles UI and safely rebinds input/Enter/Escape with an unsubscribe', () => {
    const { documentLike, nodes } = fixture();
    const overlays = createOverlays(documentLike);
    const firstSearch = vi.fn();
    const secondSearch = vi.fn();

    const unsubscribeFirst = overlays.bindSearch(firstSearch);
    expect(overlays.listenerCount).toBe(2);
    const unsubscribeSecond = overlays.bindSearch(secondSearch);
    expect(overlays.listenerCount).toBe(2);
    unsubscribeFirst();
    expect(overlays.listenerCount).toBe(2);

    nodes.searchInput.value = 'Earth';
    nodes.searchInput.dispatch('input');
    nodes.searchInput.dispatch('keydown', { key: 'Enter' });
    nodes.searchInput.dispatch('keydown', { key: 'Escape' });
    expect(firstSearch).not.toHaveBeenCalled();
    expect(secondSearch.mock.calls).toEqual([
      ['Earth', false],
      ['Earth', true],
      ['', false]
    ]);
    expect(nodes.searchInput.value).toBe('');

    overlays.toggleUi();
    expect(documentLike.body.classList.contains('ui-hidden')).toBe(true);
    unsubscribeSecond();
    unsubscribeSecond();
    expect(overlays.listenerCount).toBe(0);
  });

  it('disposes active listeners and a pending timer exactly once and remains terminal', () => {
    const { documentLike, nodes, timerWindow } = fixture();
    const overlays = createOverlays(documentLike);
    overlays.bindSearch(vi.fn());
    overlays.setProbeState({ visible: true, touching: true });
    overlays.setProbeState({ visible: false, touching: false });

    overlays.dispose();
    overlays.dispose();

    expect(timerWindow.clearTimeout).toHaveBeenCalledTimes(1);
    expect(nodes.searchInput.removeEventListener).toHaveBeenCalledTimes(2);
    expect(overlays.listenerCount).toBe(0);
    expect(overlays.bindSearch(vi.fn())).toEqual(expect.any(Function));
    expect(overlays.listenerCount).toBe(0);
  });
});
