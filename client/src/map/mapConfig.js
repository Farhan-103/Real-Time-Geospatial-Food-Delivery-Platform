// Centralize marker appearance and map timings for the upcoming Leaflet views.
import { settings } from '../config.js';
export const mapConfig = {
  sideKm: settings.sideKm,
  minMoveMeters: settings.minMoveMeters,
  tiles: settings.tiles,
  maxZoom: 19,
  zoomSteps: 2,
  padding: 0.05,
  userOffset: 10000,
  moveMs: 600,
  pulseMs: 1500,
  accuracyWarning: 500,
  accuracyCap: 1000,
  pins: {
    user: { label: 'U', size: 34, color: '#7841cc' },
    restaurant: { label: 'R', size: 28, color: '#dc352d' },
    free: { label: 'D', size: 28, color: '#2469db' },
    offered: { label: 'D', size: 28, color: '#2469db', ring: '#f59e0b' },
    busy: { label: 'AD', size: 32, color: '#16824b' },
  },
};
