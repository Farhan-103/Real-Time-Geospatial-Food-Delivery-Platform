// Reset React, browser storage and test doubles between client tests.
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
// Unmount first so effect cleanup can still access browser services.
function reset() {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
}
afterEach(reset);

// Tell Leaflet that jsdom can create SVG paths without loading any map tiles.
function svgRect() {
  return {};
}
SVGSVGElement.prototype.createSVGRect = svgRect;
