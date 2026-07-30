import { angleForCycle, daysSinceJ2000 } from '../lib/math.js';

function assertValidDate(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new TypeError('Celestial cycle date must be a valid Date.');
  }
}

function finiteNumber(value, field, definition) {
  if (!Number.isFinite(value) || value === 0) {
    throw new TypeError(
      `${definition?.id ?? definition?.name ?? 'Celestial definition'} requires a finite, non-zero ${field}.`
    );
  }
  return value;
}

function finitePhase(value, field, definition) {
  if (!Number.isFinite(value)) {
    throw new TypeError(
      `${definition?.id ?? definition?.name ?? 'Celestial definition'} requires a finite ${field}.`
    );
  }
  return value;
}

export function orbitAngleAt(date, definition) {
  assertValidDate(date);
  const periodDays = finiteNumber(definition?.periodDays, 'periodDays', definition);
  const phaseDeg = finitePhase(
    definition?.meanLongitudeDeg ?? definition?.startDeg ?? 0,
    'orbit phase',
    definition
  );
  return angleForCycle(daysSinceJ2000(date), periodDays, phaseDeg);
}

export function spinAngleAt(date, definition) {
  assertValidDate(date);
  const rotationDays = finiteNumber(
    definition?.rotationDays,
    'rotationDays',
    definition
  );
  // meanLongitudeDeg describes orbital position, not surface orientation.
  const phaseDeg = finitePhase(definition?.spinPhaseDeg ?? 0, 'spin phase', definition);
  return angleForCycle(daysSinceJ2000(date), rotationDays, phaseDeg);
}
