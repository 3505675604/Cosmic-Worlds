export const FLAGSHIP_QUALITY = Object.freeze({
  maxPixelRatio: 2,
  antialias: true,
  powerPreference: 'high-performance',
  toneMappingExposure: 1.08,
  sphereSegments: [256, 128],
  maxAnisotropy: 16,
  bloom: { threshold: 1.08, strength: 0.38, radius: 0.42 },
  depthOfField: {
    enabled: true,
    focus: 2018.7254453550374,
    aperture: 0.000005,
    maxBlur: 0.002
  },
  particles: { far: 18000, mid: 6500, near: 1300, dust: 9000 },
  renderScaleFloor: 1
});
