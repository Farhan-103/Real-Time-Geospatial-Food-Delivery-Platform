// Read only public Vite settings and check them before mounting the app.
const env = import.meta.env;
export const settings = {
  api: env.VITE_API_URL ?? 'http://localhost:5000/api',
  socket: env.VITE_SOCKET_URL ?? 'http://localhost:5000',
  tiles: env.VITE_OSM_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  sideKm: Number(env.VITE_MAP_SIDE_KM ?? 2),
  minMoveMeters: Number(env.VITE_MIN_MOVE_METERS ?? 100),
  currency: env.VITE_CURRENCY_SYMBOL ?? '₹',
};
for (const key of ['api', 'socket', 'tiles']) {
  if (
    !URL.canParse(settings[key]) ||
    !['https:', 'http:'].includes(new URL(settings[key]).protocol)
  )
    throw new Error('Invalid client URL for ' + key);
}
for (const key of ['sideKm', 'minMoveMeters'])
  if (!Number.isFinite(settings[key]) || settings[key] <= 0)
    throw new Error('Invalid distance for ' + key);
if (!settings.currency.trim()) throw new Error('Missing VITE_CURRENCY_SYMBOL');
