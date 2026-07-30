import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const HERO_SIZES = Object.freeze([
  Object.freeze({
    name: '1080p',
    filename: 'hero-1080p.png',
    width: 1920,
    height: 1080
  }),
  Object.freeze({
    name: '1440p',
    filename: 'hero-1440p.png',
    width: 2560,
    height: 1440
  }),
  Object.freeze({
    name: '4k',
    filename: 'hero-4k.png',
    width: 3840,
    height: 2160
  })
]);

async function rendererString(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('#universeCanvas');
    const gl = canvas.getContext('webgl2');
    const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
    return rendererInfo
      ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
  });
}

for (const size of HERO_SIZES) {
  test(`hero composition ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/?deterministic=1');
    await page.waitForFunction(
      () => window.__UNIVERSE_READY__ === true,
      undefined,
      { timeout: 90_000 }
    );
    const renderer = await rendererString(page);
    expect(renderer).toContain('D3D11');
    expect(renderer).not.toContain('SwiftShader');

    const canvas = page.locator('#universeCanvas');
    await expect(canvas).toHaveScreenshot(size.filename, {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
      threshold: 0.08
    });

    const screenshot = await canvas.screenshot();
    const metadata = await sharp(screenshot).metadata();
    const stats = await sharp(screenshot).stats();
    const luma =
      stats.channels[0].mean * 0.2126
      + stats.channels[1].mean * 0.7152
      + stats.channels[2].mean * 0.0722;
    expect(metadata.width).toBe(size.width);
    expect(metadata.height).toBe(size.height);
    expect(luma).toBeGreaterThanOrEqual(12);
    expect(luma).toBeLessThan(80);
  });
}
