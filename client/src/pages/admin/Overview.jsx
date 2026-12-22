// Show the unrestricted admin map and the live assignment log for this session.
import { MapContainer, TileLayer, CircleMarker, Tooltip } from 'react-leaflet';
import { latLngBounds } from 'leaflet';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useSocketEvent } from '../../hooks/useSocketEvent.js';
import { eventText, mapEvents } from '../../map/model.js';
import { mapConfig } from '../../map/mapConfig.js';
import { Courier, palette } from '../../map/LiveMap.jsx';
import { get, Pending } from '../user/shared.jsx';
import { colors } from './Lists.jsx';

// Merge agent changes globally without the customer map's square filter.
function merge(state, { agents }) {
  const rows = new Map();
  for (const agent of [...state.agents, ...agents]) rows.set(agent.id, agent);
  return { ...state, agents: [...rows.values()] };
}
// Apply a single agent transition using the same stable id.
function update(state, { agent }) {
  return merge(state, { agents: [agent] });
}
const events = {
  'agents:refreshed': merge,
  'agent:status': update,
  'agents:removed': mapEvents['agents:removed'],
};
// Use non-clickable circles with tooltips for restaurant status.
function marker(r) {
  return (
    <CircleMarker
      key={r.id}
      center={r.location}
      radius={8}
      pathOptions={{ color: 'white', weight: 2, fillColor: colors[r.status], fillOpacity: 1 }}
    >
      <Tooltip>
        {r.name} · {r.status.replaceAll('_', ' ')}
      </Tooltip>
    </CircleMarker>
  );
}
// Reuse the moving courier pins from the customer's map.
function courier(a) {
  return <Courier key={a.id} agent={a} />;
}
// Associate each circle color with a readable status.
function key([status, color]) {
  return (
    <span key={status}>
      <i style={{ background: color }} />
      {status.replaceAll('_', ' ')}
    </span>
  );
}
// Render the newest event first using the shared assignment vocabulary.
function event(row) {
  return (
    <li key={row.id}>
      <time>{new Date(row.at).toLocaleTimeString()}</time>
      {eventText(row)}
    </li>
  );
}
// Fit all known points once and preserve the admin's chosen pan and zoom thereafter.
export function Overview({ log }) {
  const request = useSnapshot('/admin/map', get, events);
  // A hidden restaurant might be closed or suspended, so ask for its actual status.
  useSocketEvent('restaurant:hidden', request.retry);
  useSocketEvent('restaurant:live', request.retry);
  useSocketEvent('claim:new', request.retry);
  if (!request.data) return <Pending request={request} />;
  const { agents, restaurants } = request.data;
  const bounds = latLngBounds([]);
  for (const row of [...restaurants, ...agents]) bounds.extend(row.location);
  const view = bounds.isValid()
    ? { bounds, boundsOptions: { padding: [32, 32], maxZoom: 16 } }
    : { center: [0, 0], zoom: 2 };
  return (
    <div className="split">
      <section className="stack overview" style={palette()}>
        <MapContainer {...view}>
          <TileLayer
            url={mapConfig.tiles}
            maxZoom={mapConfig.maxZoom}
            attribution="&copy; OpenStreetMap contributors"
          />
          {restaurants.map(marker)}
          {agents.map(courier)}
        </MapContainer>
        <div className="map-key">{Object.entries(colors).map(key)}</div>
        <p>
          {restaurants.length} restaurants · {agents.length} agents
        </p>
      </section>
      <aside className="panel stack">
        <h2>Live assignments</h2>
        {log.length ? (
          <ol className="activity" aria-live="polite">
            {log.map(event)}
          </ol>
        ) : (
          <p>Waiting for assignment activity.</p>
        )}
      </aside>
    </div>
  );
}
