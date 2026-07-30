# Flagship Universe Quality Verification

Status: **PASS**

Verification date: 2026-07-29. The measurements and captures below use the
full desktop quality profile: the complete flagship particle budgets, project
4K textures, atmosphere, clouds, night lights, Bloom, and hero depth of field.

## Target machine and renderer

| Item | Measured value |
| --- | --- |
| OS | Windows 11 Pro x64, version `10.0.26200`, build `26200` |
| Memory | 16 GB system RAM |
| GPU | NVIDIA GeForce RTX 3060 Laptop GPU, 6144 MiB |
| NVIDIA driver | `592.82` |
| Browser | System Google Chrome `150.0.7871.182`, headed |
| API | `WebGL 2.0 (OpenGL ES 3.0 Chromium)` |
| Vendor | `Google Inc. (NVIDIA)` |
| Renderer | `ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520) Direct3D11 vs_5_0 ps_5_0, D3D11)` |
| Cold load | `4052.2327 ms` |

The headed browser was launched with GPU/WebGL enabled, the GPU blocklist
ignored, ANGLE forced to D3D11, and background/occlusion throttling disabled.
The renderer assertion rejected SwiftShader before measurement.

## Target-GPU performance

Each row is a warmed rolling window of exactly 240 real RAF frame intervals.
The frame statistics are based on RAF timestamps rather than clamped simulation
delta. Renderer resources were sampled after successful frames.

| Resolution | View | Samples | Median (ms) | p95 (ms) | Gate (ms) | Draw calls | Textures | Geometries | Result |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 2560×1440 | Hero | 240 | 5.6 | 6.3 | ≤20.0 | 97 | 54 | 27 | PASS |
| 2560×1440 | Free flight | 240 | 5.6 | 6.5 | ≤20.0 | 81 | 54 | 27 | PASS |
| 2560×1440 | Orion / dense nebula focus | 240 | 5.6 | 5.7 | ≤20.0 | 94 | 56 | 28 | PASS |
| 3840×2160 | Hero | 240 | 11.1 | 11.9 | ≤33.4 | 97 | 54 | 27 | PASS |
| 3840×2160 | Free flight | 240 | 11.1 | 11.5 | ≤33.4 | 81 | 54 | 27 | PASS |
| 3840×2160 | Orion / dense nebula focus | 240 | 11.1 | 11.4 | ≤33.4 | 94 | 56 | 28 | PASS |

The measurement collectors reported zero console errors, page errors,
failed responses, or request failures at both resolutions. All scenarios kept
one active render loop.

## Deterministic visual baselines

The real `#universeCanvas` was captured with `?deterministic=1`. Comparison
uses `maxDiffPixelRatio: 0.02` and `threshold: 0.08`; Sharp independently
checks the exact dimensions and restrained non-black luma (`12 ≤ luma < 80`).

| Baseline | Dimensions | Mean luma | SHA-256 | Result |
| --- | ---: | ---: | --- | --- |
| `tests/visual/__snapshots__/hero-1080p.png` | 1920×1080 | 14.768454 | `48231d9a354edddac00650158327ff333bbc56d6f1d14557198f5faa81033003` | PASS |
| `tests/visual/__snapshots__/hero-1440p.png` | 2560×1440 | 14.468548 | `9eb484c7782670fe9dee05b25988d9e0da23cd62426289bba9e1d5abed7d987a` | PASS |
| `tests/visual/__snapshots__/hero-4k.png` | 3840×2160 | 14.135158 | `d460d3dcc306272195b28164ef09f7ea369da16303b22d1e912f8db80287bbf7` | PASS |

All three PNGs were inspected at original resolution. The final independent
live audit found no P1/P2 issue: Earth/cloud/night alignment, the clean circular
Sun, supporting planets, star hierarchy, black negative space, localized blue
nebula, and warm edge-on galaxy all passed.

## Failure-path evidence

- Aborting `earth_day_4k.webp` leaves the loading screen visible with
  `资源加载失败 —`, the critical key `earthDay`, the failing path
  `earth_day_4k.webp`, and the original cause. Readiness remains false,
  no debug runtime is published, and pending RAF ownership is zero.
- Forcing `canvas.getContext('webgl2')` to return `null` leaves the loading
  screen visible with `此体验需要支持 WebGL2 的独立显卡与现代浏览器。`.
  Readiness remains false, no debug runtime is published, and pending RAF
  ownership is zero.

Both cases are covered by development E2E and therefore cannot degrade into a
silent black canvas.

## Resource and lifecycle evidence

The development resource-health test performs one warm-up Earth focus/reset,
then 30 further cycles through the public search and real central selection
path. Every focused and reset snapshot equals the warmed texture, geometry,
listener, and render-loop baseline. Every reset also proves:

- selection, hover, selection source, search matches, and active keys are empty;
- camera yaw `0.34`, pitch `0.12`, scale `42`, and target `(0, 0, 0)` are
  restored;
- listener ownership remains one and active render-loop ownership remains one;
- console errors, page errors/unhandled exceptions, failed responses, and
  request failures remain empty.

Result: **PASS — no texture, geometry, listener, or RAF growth in 30 cycles.**

## Design acceptance matrix

| # | Acceptance criterion | Evidence | Result |
| ---: | --- | --- | --- |
| 1 | Existing drag, zoom, free flight, search, selection, and information interactions remain intact | Five legacy-parity E2E cases plus flagship drag/wheel/hover/search/focus/reset cases pass; a single live canvas and selection source remain observable. | PASS |
| 2 | Opening shot has a layered cinematic composition | Original-resolution captures retain the Earth hero, circular Sun, Jupiter, Mars, Moon, Ceres, deep negative space, blue nebular knot, and warm edge-on galaxy. | PASS |
| 3 | Earth has high-resolution surface, clouds, night lights, and Sun-controlled atmosphere | Project 4K day/night/cloud assets, independent cloud drift, aligned city lights/terminator, narrow atmosphere rim, and restrained ocean/specular response are present and visually audited. | PASS |
| 4 | Major bodies retain recognizable material traits | Jupiter banding, Mars color/topography, lunar and Ceres crater detail, and the strict circular granular Sun are visible; solar-system material/unit coverage passes. | PASS |
| 5 | Visible star particles use flagship quality without a repeated texture look | Full counts (`18000/6500/1300` stars) remain; seeded temperature, core, halo, energy, size, and rotated diffraction variation are shader-driven and unit-tested. | PASS |
| 6 | Dust and nebulae provide nonrepeating depth, parallax, and fade | Full 9000-particle dust budget, layered point fields, localized depth-tested accents, and distance/seed variation remain; no sheet intersection or repeated-card defect was found. | PASS |
| 7 | 1440p and 4K output is sharp, clean-black, and uses restrained Bloom | Original-resolution visual audit passes; baseline mean luma is 14.47 at 1440p and 14.14 at 4K, with Bloom threshold/strength preserving highlights instead of raising the whole background. | PASS |
| 8 | Discrete-GPU runtime is stable without resource leaks | All six RTX 3060/D3D11 p95 measurements pass by wide margins; the warmed 30-cycle test shows no resource/listener/RAF growth. | PASS |
| 9 | Runtime assets are project-local and traceable | `assets/source-manifest.json` traces runtime assets. Generated `earth_cloud_alpha_4k_v2.png` is project-local, records `project:imagegen` provenance, and has SHA-256 `7ba5f98586e56697ae7a3f9705af22df3432ed880358e3305a15cfd9994a8c24`. | PASS |
| 10 | Critical loading/render failures are explicit and never become a silent black screen | Exact missing-asset and missing-WebGL2 E2E cases keep visible diagnostics, false readiness, and zero pending RAF ownership. | PASS |

## Verification commands

| Command | Result |
| --- | --- |
| `npm run test` | PASS — 19 files, 155 tests |
| `npm run build` | PASS — 54 modules transformed |
| `npm run test:e2e` | PASS — 14 passed, 1 production-only smoke skipped |
| `npm run test:visual -- --update-snapshots` | PASS — 3 baselines updated |
| `npm run test:visual` | PASS — 3 comparisons |
| `npx playwright test tests/e2e/universe.spec.js --project=production-preview` | PASS — production smoke passed, 9 development-only cases skipped |
| `npm run check` | PASS — unit, build, and development E2E |
| `git diff --check` | PASS |

Final runtime-health conclusion: no shader compile/link errors, texture 404s,
console errors, unhandled rejections, failed network responses, or resource
growth were observed. The independent visual/code audit reported no P1/P2
findings.
