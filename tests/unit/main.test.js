import { expect, it, vi } from 'vitest';

const runtime = vi.hoisted(() => {
  const overlays = {
    showError: vi.fn()
  };
  return {
    error: new Error('sourceManifest.parse failed'),
    overlays,
    createOverlays: vi.fn(() => overlays),
    createUniverseApp: vi.fn()
  };
});

vi.mock('../../src/ui/overlays.js', () => ({
  createOverlays: runtime.createOverlays
}));
vi.mock('../../src/core/universe-app.js', () => ({
  createUniverseApp: runtime.createUniverseApp
}));
vi.mock('../../src/config/quality.js', () => ({
  FLAGSHIP_QUALITY: {}
}));

it('does not overwrite the phase-aware error already rendered by UniverseApp', async () => {
  runtime.createUniverseApp.mockRejectedValueOnce(runtime.error);
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('document', {
    querySelector: vi.fn(() => ({ id: 'universeCanvas' }))
  });

  await import('../../src/main.js');

  expect(runtime.createUniverseApp).toHaveBeenCalledTimes(1);
  expect(runtime.overlays.showError).not.toHaveBeenCalled();
  expect(consoleError).toHaveBeenCalledWith(runtime.error);
  vi.unstubAllGlobals();
  consoleError.mockRestore();
});
