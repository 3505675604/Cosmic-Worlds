import { describe, expect, it } from 'vitest';
import {
  angleForCycle,
  mulberry32,
  scaleLevelToDistance
} from '../../src/lib/math.js';

describe('deterministic universe math', () => {
  it('repeats seeded random sequences exactly', () => {
    const left = mulberry32(20260729);
    const right = mulberry32(20260729);
    expect(Array.from({ length: 8 }, left)).toEqual(Array.from({ length: 8 }, right));
  });

  it('keeps the multiscale camera monotonic', () => {
    expect(scaleLevelToDistance(0.01)).toBeLessThan(scaleLevelToDistance(1));
    expect(scaleLevelToDistance(1)).toBeLessThan(scaleLevelToDistance(1000));
  });

  it('reverses retrograde rotation', () => {
    expect(angleForCycle(10, -20, 0)).toBeCloseTo(-Math.PI, 8);
  });
});
