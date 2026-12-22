// Combine location choices with the live map, assignment history and nearby suggestions.
import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth.js';
import { useGeolocation } from '../../hooks/useGeolocation.js';
import { useMapData } from '../../hooks/useMapData.js';
import { api } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { LiveMap } from '../../map/LiveMap.jsx';
import { linkedShop, eventText } from '../../map/model.js';
import { Pending, Recommended } from './shared.jsx';

// Search only on explicit submission so typing never hits the geocoder.
function Options({ locate, busy }) {
  const [results, setResults] = useState();
  const [searching, setSearching] = useState(false);
  const toast = useToast();
  // Ask the local API for up to five places.
  async function search(e) {
    e.preventDefault();
    const q = e.currentTarget.elements.place.value.trim();
    if (!q) return;
    setSearching(true);
    try {
      setResults(await api.post('/geo/search', { q }));
    } catch (error) {
      toast(error.message, true);
    } finally {
      setSearching(false);
    }
  }
  // Offer one labeled result without showing raw coordinates.
  function option(point, index) {
    // Save this selection as the delivery point.
    function select() {
      void locate(point);
    }
    return (
      <button key={index} disabled={busy} onClick={select}>
        {point.label}
      </button>
    );
  }
  // Use the latest activated restaurant as a demo center.
  function demo() {
    void locate('demo');
  }
  // Ask for another GPS reading.
  function retry() {
    void locate();
  }
  return (
    <div className="stack">
      <form className="filters" onSubmit={search}>
        <label>
          Search a place
          <input required maxLength={200} name="place" placeholder="Area or landmark" />
        </label>
        <button className="action" disabled={busy || searching}>
          {searching ? 'Searching…' : 'Search places'}
        </button>
      </form>
      {results?.length === 0 && <p>No places found.</p>}
      {results?.slice(0, 5).map(option)}
      <div className="row">
        <button onClick={demo} disabled={busy}>
          Use demo location
        </button>
        <button onClick={retry} disabled={busy}>
          Try again
        </button>
      </div>
    </div>
  );
}
// Show a readable activity row with a local timestamp.
function entry(event) {
  return (
    <li key={event.id}>
      <time dateTime={event.at}>
        {new Date(event.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </time>
      {eventText(event)}
    </li>
  );
}
// Refresh free agents on demand and let socket events update every open map.
function Nearby({ center, accuracy }) {
  const request = useMapData(center);
  const { data } = request;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // Disable the control while the server moves eligible agents.
  async function refresh() {
    setBusy(true);
    try {
      await api.post('/map/refresh-agents', center);
      toast('Free agents refreshed');
    } catch (error) {
      toast(error.message, true);
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <Pending request={request} />;
  // Pair active agents with the local restaurant from their assignment log.
  function connect(agent) {
    return { ...agent, restaurant: linkedShop(data, agent) };
  }
  return (
    <div className="split">
      <LiveMap
        center={center}
        sideKm={data.sideKm}
        restaurants={data.restaurants}
        agents={data.agents.map(connect)}
        accuracyMeters={accuracy}
      />
      <aside className="panel stack">
        <div className="row">
          <h2>Live activity</h2>
          <button onClick={refresh} disabled={busy}>
            Refresh agents
          </button>
        </div>
        <p>
          {data.restaurants.length} open restaurants · {data.agents.length} agents
        </p>
        {data.recentLog.length ? (
          <ol aria-live="polite" className="activity">
            {data.recentLog.map(entry)}
          </ol>
        ) : (
          <p>New delivery offers and assignments will appear here.</p>
        )}
      </aside>
    </div>
  );
}
// Explain the location request and retain the existing map if a new reading fails.
export function Dashboard() {
  const { user } = useAuth();
  const { address, discovery, accuracy, error, busy, locate, forget, paused } = useGeolocation(
    user.id,
  );
  // Let the customer confirm removal before changing the saved address.
  function remove() {
    if (
      window.confirm('Remove your saved address? Existing orders keep their delivery details.')
    )
      void forget();
  }
  // Read once more using the same movement rule.
  function update() {
    void locate();
  }
  return (
    <>
      <div className="row">
        <h1>Home</h1>
        {address && (
          <button disabled={busy} onClick={update}>
            Update my location
          </button>
        )}
      </div>
      <section className="panel stack location">
        <p>
          We use your location for delivery and send the surrounding map area to
          OpenStreetMap’s Overpass service to find restaurants.
        </p>
        {discovery && address && <p role="status">{discovery}</p>}
        {busy && <p role="status">Checking your location…</p>}
        {address && (
          <div className="row">
            <strong>Deliver to · {address.text}</strong>
            <button onClick={remove} disabled={busy}>
              Remove saved address
            </button>
          </div>
        )}
        {(error || paused) && (
          <>
            {error ? (
              <p role="alert">{error}</p>
            ) : (
              <p>
                Automatic location updates are paused in this tab. Choose a place or try GPS
                again.
              </p>
            )}
            <Options locate={locate} busy={busy} />
          </>
        )}
      </section>
      {address && (
        <>
          <Nearby center={address.location} accuracy={accuracy} />
          <Recommended center={address.location} />
        </>
      )}
    </>
  );
}
