// Scope the live map room to the current square.
import { useSnapshot } from './useSnapshot.js';
import { api } from '../api/client.js';
import { mapEvents, withLinks } from '../map/model.js';
// Fetch the map from the named coordinates supplied by the dashboard or order.
function load(key) {
  return api.get('/map', { params: JSON.parse(key) }).then(withLinks);
}
// Reuse a subscription while the numeric center is unchanged.
export function useMapData(center) {
  return useSnapshot(
    center && JSON.stringify({ lat: center.lat, lng: center.lng }),
    load,
    mapEvents,
    'map',
  );
}
