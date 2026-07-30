export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function damp(current, target, smoothing, delta) {
  return current + (target - current) * (1 - Math.exp(-smoothing * delta));
}

export function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function scaleLevelToDistance(scaleLevel) {
  const minScale = 0.01;
  const maxScale = 1000;
  const minDistance = 16;
  const maxDistance = 7600;
  const normalized = (scaleLevel - minScale) / (maxScale - minScale);
  return minDistance + Math.pow(Math.max(0, normalized), 0.42) * (maxDistance - minDistance);
}

export function auToSceneRadius(au) {
  return 72 + Math.log10(1 + au) * 720;
}

export function lyToSceneRadius(lightYears) {
  return 1380 + Math.log10(1 + lightYears) * 430;
}

export function daysSinceJ2000(date) {
  return (date.getTime() - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000;
}

export function angleForCycle(days, periodDays, startDeg = 0) {
  const direction = periodDays < 0 ? -1 : 1;
  return ((startDeg + direction * (days / Math.abs(periodDays)) * 360) * Math.PI) / 180;
}
