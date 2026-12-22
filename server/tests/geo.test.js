// Measure the map helpers independently of MongoDB and the network.
import { test, expect } from 'vitest';
import {
  boxFromCenter,
  boxPolygon,
  haversineMeters,
  isPointInBox,
  randomPointInBox,
  fromPoint,
  toPoint,
} from '../src/utils/geo.js';

// Check both axes at the equator and where longitude degrees are narrower.
function sizes() {
  for (const lat of [0, 60]) {
    const { north, south, east, west } = boxFromCenter(lat, 10, 2);
    const width = haversineMeters({ lat, lng: west }, { lat, lng: east });
    const height = haversineMeters({ lat: south, lng: 10 }, { lat: north, lng: 10 });
    for (const meters of [width, height]) expect(Math.abs(meters - 2000)).toBeLessThan(20);
  }
}
// Check each edge, points just outside and the order of polygon corners.
function boundaries() {
  const box = { west: 1, south: 2, east: 3, north: 4 };
  for (const [lat, lng] of [
    [2, 2],
    [4, 2],
    [3, 1],
    [3, 3],
    [2, 1],
  ])
    expect(isPointInBox(lat, lng, box)).toBe(true);
  for (const [lat, lng] of [
    [1.99, 2],
    [4.01, 2],
    [3, 0.99],
    [3, 3.01],
  ])
    expect(isPointInBox(lat, lng, box)).toBe(false);
  expect(boxPolygon(box)).toEqual({
    type: 'Polygon',
    coordinates: [
      [
        [1, 2],
        [3, 2],
        [3, 4],
        [1, 4],
        [1, 2],
      ],
    ],
  });
  for (let i = 0; i < 500; i++) {
    const { lat, lng } = randomPointInBox(box);
    expect(isPointInBox(lat, lng, box)).toBe(true);
  }
}
// Verify longitude-first storage and reject invalid input at the boundary.
function conversions() {
  expect(toPoint(5, 120).coordinates).toEqual([120, 5]);
  expect(fromPoint(toPoint(5, 120))).toEqual({ lat: 5, lng: 120 });
  for (const pair of [
    [NaN, 0],
    [0, Infinity],
    [91, 0],
    [0, -181],
    ['0', 1],
  ])
    expect(toPoint.bind(null, ...pair)).toThrow();
  for (const lat of [-86, 86]) expect(boxFromCenter.bind(null, lat, 0, 2)).toThrow();
  expect(boxFromCenter.bind(null, 0, 180, 2)).toThrow();
  expect(fromPoint.bind(null, { type: 'Point', coordinates: [] })).toThrow();
}
test('square dimensions within one percent', sizes);
test('inclusive edges, closed counter-clockwise polygon and random samples', boundaries);
test('point conversion and invalid locations', conversions);
