// Check square measurements and edge handling with browser-style points.
import { expect, test } from 'vitest';
import {
  boxFromCenter,
  haversineMeters,
  isPointInBox,
  randomPointInBox,
} from '../src/utils/geo.js';
// Measure horizontal and vertical distance at two latitudes.
function size() {
  for (const lat of [0, 60]) {
    const { north, west, south, east } = boxFromCenter(lat, 0, 2);
    const height = haversineMeters({ lat: north, lng: 0 }, { lat: south, lng: 0 });
    const width = haversineMeters({ lat, lng: west }, { lat, lng: east });
    for (const value of [height, width]) expect(Math.abs(value - 2000)).toBeLessThan(20);
  }
}
// Check edge points, random samples and unsupported centers.
function bounds() {
  const box = boxFromCenter(5, 0, 2);
  expect(isPointInBox(box.south, box.east, box)).toBe(true);
  expect(isPointInBox(box.north, box.west, box)).toBe(true);
  expect(isPointInBox(5, box.east + 0.1, box)).toBe(false);
  for (let i = 0; i < 100; i++) {
    const { lat, lng } = randomPointInBox(box);
    expect(isPointInBox(lat, lng, box)).toBe(true);
  }
  expect(boxFromCenter.bind(null, 86, 0, 2)).toThrow();
  expect(boxFromCenter.bind(null, 0, NaN, 2)).toThrow();
}
test('both axes measure within one percent', size);
test('inclusive bounds and invalid centers', bounds);
