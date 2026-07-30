import { describe, expect, it, vi } from 'vitest';
import { ListenerBag } from '../../src/interaction/listener-bag.js';

describe('ListenerBag', () => {
  it('registers once, preserves the exact options object, and safely unsubscribes', () => {
    const target = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const options = { passive: false, capture: true };
    const bag = new ListenerBag();

    const unsubscribe = bag.add(target, 'wheel', () => {}, options);

    expect(target.addEventListener).toHaveBeenCalledWith('wheel', expect.any(Function), options);
    expect(bag.size).toBe(1);
    unsubscribe();
    unsubscribe();
    expect(target.removeEventListener).toHaveBeenCalledTimes(1);
    expect(target.removeEventListener).toHaveBeenCalledWith('wheel', expect.any(Function), options);
    expect(bag.size).toBe(0);
  });

  it('disposes every active listener exactly once and is idempotent', () => {
    const target = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const bag = new ListenerBag();
    bag.add(target, 'pointerdown', () => {});
    bag.add(target, 'pointerup', () => {});

    bag.dispose();
    bag.dispose();

    expect(target.removeEventListener).toHaveBeenCalledTimes(2);
    expect(bag.size).toBe(0);
  });
});
