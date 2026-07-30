import { FLAGSHIP_QUALITY } from './config/quality.js';
import { createUniverseApp } from './core/universe-app.js';
import './styles.css';
import { createOverlays } from './ui/overlays.js';

const overlays = createOverlays(document);

try {
  const app = await createUniverseApp({
    canvas: document.querySelector('#universeCanvas'),
    overlays,
    quality: FLAGSHIP_QUALITY
  });
  app.start();
} catch (error) {
  console.error(error);
}
