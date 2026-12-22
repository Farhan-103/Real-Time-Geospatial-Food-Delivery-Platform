// Shared geometry for address storage and square map boundaries.
export const KM_PER_DEG_LAT = 111.32;
const radians = Math.PI / 180;
const earthRadius = 6371000;

// Reject invalid world coordinates before converting or measuring them.
function check(lat, lng) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  )
    throw new RangeError('Invalid location');
}
// Ensure the square has positive dimensions and stays inside one longitude range.
function checkBox({ south, west, north, east }) {
  check(south, west);
  check(north, east);
  if (south >= north || west >= east) throw new RangeError('Invalid bounds');
}
// Build the four edges of a square centered on a supported map location.
export function boxFromCenter(lat, lng, sideKm) {
  check(lat, lng);
  if (Math.abs(lat) > 85 || !Number.isFinite(sideKm) || sideKm <= 0)
    throw new RangeError('Invalid map center or size');
  const dLat = sideKm / 2 / KM_PER_DEG_LAT;
  // A degree of longitude covers less ground towards the poles.
  const dLng = dLat / Math.cos(lat * radians);
  const box = { south: lat - dLat, west: lng - dLng, north: lat + dLat, east: lng + dLng };
  checkBox(box);
  return box;
}
// Return true for points inside the box, including all four edges.
export function isPointInBox(lat, lng, box) {
  check(lat, lng);
  checkBox(box);
  return lat >= box.south && lat <= box.north && lng >= box.west && lng <= box.east;
}
// Choose each coordinate independently using a supplied or default random source.
export function randomPointInBox(box, rng = Math.random) {
  checkBox(box);
  const { south, west, north, east } = box;
  return { lat: south + (north - south) * rng(), lng: west + (east - west) * rng() };
}
// Measure the shorter great-circle distance between two API points in meters.
export function haversineMeters(a, b) {
  check(a.lat, a.lng);
  check(b.lat, b.lng);
  const halfLat = ((b.lat - a.lat) * radians) / 2;
  const halfLng = ((b.lng - a.lng) * radians) / 2;
  const h =
    Math.sin(halfLat) ** 2 +
    Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(halfLng) ** 2;
  // Roundoff near opposite points can push the square root just above one.
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h)));
}
// Convert an API position to MongoDB's longitude-first point.
export function toPoint(lat, lng) {
  check(lat, lng);
  return { type: 'Point', coordinates: [lng, lat] };
}
// Read a stored point and return named API coordinates.
export function fromPoint(point) {
  if (
    point?.type !== 'Point' ||
    !Array.isArray(point.coordinates) ||
    point.coordinates.length !== 2
  )
    throw new RangeError('Invalid point');
  const [lng, lat] = point.coordinates;
  check(lat, lng);
  return { lat, lng };
}
// Walk counter-clockwise from the southwest corner and close the GeoJSON ring.
export function boxPolygon(box) {
  checkBox(box);
  const { south, west, north, east } = box;
  return {
    type: 'Polygon',
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  };
}
