import { ListenerBag } from '../interaction/listener-bag.js';

export const REQUIRED_OVERLAY_IDS = Object.freeze([
  'loadingScreen',
  'searchInput',
  'hoverPreview',
  'hoverKicker',
  'hoverTitle',
  'hoverPlace',
  'probeCursor'
]);

export function createOverlays(documentLike) {
  const loading = documentLike?.getElementById?.('loadingScreen');
  const input = documentLike?.getElementById?.('searchInput');
  const hover = documentLike?.getElementById?.('hoverPreview');
  const kicker = documentLike?.getElementById?.('hoverKicker');
  const title = documentLike?.getElementById?.('hoverTitle');
  const place = documentLike?.getElementById?.('hoverPlace');
  const probe = documentLike?.getElementById?.('probeCursor');
  const listeners = new ListenerBag();
  const view = documentLike?.defaultView || globalThis;
  let timer = null;
  let disposed = false;
  let touchActive = false;
  let searchBinding = null;
  let lastHoverContent = '';
  let lastHoverPointer = '';
  const loadingText = () => loading?.querySelector?.('div:last-child') || loading;

  function clearOwnedTimer() {
    if (timer === null) return;
    view.clearTimeout(timer);
    timer = null;
  }

  function setProbeClass(name, value) {
    probe?.classList?.toggle(name, Boolean(value));
  }

  function positionHover(info, pointer) {
    const x = Number(pointer?.x ?? pointer?.clientX);
    const y = Number(pointer?.y ?? pointer?.clientY);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !hover?.getBoundingClientRect) return;
    const contentKey = `${info.kicker || ''}\u0000${info.title || ''}\u0000${info.detail || ''}`;
    const pointerKey = `${x}\u0000${y}`;
    if (contentKey === lastHoverContent && pointerKey === lastHoverPointer) return;
    lastHoverContent = contentKey;
    lastHoverPointer = pointerKey;
    const rect = hover.getBoundingClientRect();
    const width = view.innerWidth ?? documentLike?.documentElement?.clientWidth ?? 0;
    const height = view.innerHeight ?? documentLike?.documentElement?.clientHeight ?? 0;
    const margin = 12;
    const left = Math.min(
      Math.max(margin, x + 18),
      Math.max(margin, width - rect.width - margin)
    );
    const top = Math.min(
      Math.max(margin, y + 18),
      Math.max(margin, height - rect.height - margin)
    );
    hover.style.left = `${left}px`;
    hover.style.top = `${top}px`;
  }

  const api = {
    assertReady() {
      const nodes = {
        loadingScreen: loading,
        searchInput: input,
        hoverPreview: hover,
        hoverKicker: kicker,
        hoverTitle: title,
        hoverPlace: place,
        probeCursor: probe
      };
      const missing = REQUIRED_OVERLAY_IDS.filter((id) => !nodes[id]);
      if (missing.length) {
        throw new TypeError(
          `Missing required universe DOM nodes: ${missing.join(', ')}`
        );
      }
    },
    setLoadingProgress(value) {
      if (disposed) return;
      const percent = Math.round(Math.max(0, Math.min(1, Number(value) || 0)) * 100);
      const node = loadingText();
      if (node) node.textContent = `正在载入真实天体... ${percent}%`;
    },
    completeLoading() {
      if (!disposed) loading?.classList?.add('done');
    },
    showError(message) {
      if (disposed) return;
      const node = loadingText();
      if (node) node.textContent = `加载失败：${message}`;
      loading?.classList?.remove('done');
    },
    showHover(info = {}, pointer) {
      if (disposed) return;
      if (kicker) kicker.textContent = info.kicker || '';
      if (title) title.textContent = info.title || '';
      if (place) place.textContent = info.detail || '';
      if (hover) hover.style.display = 'block';
      positionHover(info, pointer);
    },
    hideHover() {
      if (!disposed && hover) hover.style.display = 'none';
    },
    setProbeState({
      x,
      y,
      visible,
      hovering,
      dragging,
      touching
    } = {}) {
      if (disposed || !probe) return;
      if (Number.isFinite(x)) probe.style.setProperty('--probe-x', `${x}px`);
      if (Number.isFinite(y)) probe.style.setProperty('--probe-y', `${y}px`);
      if (hovering !== undefined) setProbeClass('is-hovering', hovering);
      if (dragging !== undefined) setProbeClass('is-dragging', dragging);
      if (touching === true) {
        clearOwnedTimer();
        touchActive = true;
        setProbeClass('is-touching', true);
        if (visible !== undefined) setProbeClass('is-visible', visible);
        return;
      }
      if (touching === false && touchActive) {
        clearOwnedTimer();
        timer = view.setTimeout(() => {
          timer = null;
          touchActive = false;
          setProbeClass('is-touching', false);
          if (visible !== undefined) setProbeClass('is-visible', visible);
        }, 720);
        return;
      }
      if (visible !== undefined) setProbeClass('is-visible', visible);
      if (touching === false) setProbeClass('is-touching', false);
    },
    toggleUi() {
      if (!disposed) documentLike?.body?.classList?.toggle('ui-hidden');
    },
    bindSearch(search) {
      if (disposed || typeof search !== 'function' || !input) return () => {};
      searchBinding?.();
      const onInput = () => search(input.value, false);
      const onKey = (event) => {
        if (event.key === 'Enter') search(input.value, true);
        if (event.key === 'Escape') {
          input.value = '';
          search('', false);
        }
      };
      const removeInput = listeners.add(input, 'input', onInput);
      const removeKey = listeners.add(input, 'keydown', onKey);
      let active = true;
      const unsubscribe = () => {
        if (!active) return;
        active = false;
        removeInput();
        removeKey();
        if (searchBinding === unsubscribe) searchBinding = null;
      };
      searchBinding = unsubscribe;
      return unsubscribe;
    },
    get listenerCount() {
      return listeners.size;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      searchBinding = null;
      listeners.dispose();
      clearOwnedTimer();
      touchActive = false;
    }
  };
  return api;
}
