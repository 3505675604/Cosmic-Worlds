export function classifyParticleTier({ projectedPixels, named }) {
  if (named || projectedPixels >= 3) return 'near';
  if (projectedPixels >= 0.75) return 'mid';
  if (projectedPixels >= 0.12) return 'far';
  return 'culled';
}
