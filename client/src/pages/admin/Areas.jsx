// Manage demo agents around an explicit center.
import { useState } from 'react';
import { settings } from '../../config.js';
import { api } from '../../api/client.js';
import { useAction } from '../../hooks/useAction.js';
import { useToast } from '../../components/Toast.jsx';
import { boxFromCenter } from '../../utils/geo.js';

// Manage simulated agents without changing restaurant data.
export function Areas() {
  const { busy, run } = useAction();
  const [center, setCenter] = useState({ lat: '', lng: '' });
  const [locating, setLocating] = useState(false);
  const [summary, setSummary] = useState('');
  const toast = useToast();
  // Preserve partial input while editing one coordinate.
  function edit(e) {
    setCenter({ ...center, [e.target.name]: e.target.value });
  }
  // Read one position only when the administrator asks.
  function locate() {
    // Fill the form without spawning agents.
    function success({ coords }) {
      setCenter({ lat: coords.latitude, lng: coords.longitude });
      setLocating(false);
    }
    // Keep manual entry available after a denial or timeout.
    function fail() {
      setLocating(false);
      toast('Location unavailable. Enter a center manually.', true);
    }
    if (!navigator.geolocation) return fail();
    setLocating(true);
    navigator.geolocation.getCurrentPosition(success, fail, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  }
  // Validate the full square before sending numeric coordinates.
  async function submit(e) {
    e.preventDefault();
    const point = { lat: Number(center.lat), lng: Number(center.lng) };
    try {
      boxFromCenter(point.lat, point.lng, settings.sideKm);
    } catch {
      return toast('Choose a supported map center.', true);
    }
    point.count = e.currentTarget.elements.count.valueAsNumber;
    setSummary('');
    const response = await run(
      api.post.bind(api, '/admin/agents/spawn', point),
      'Agent request completed',
    );
    if (!response) return;
    setSummary(response.result.agents.length + ' agents added');
  }
  // Free agents are cleared globally, including other map areas.
  async function clear() {
    if (!window.confirm('Clear all free agents in every area?')) return;
    const response = await run(api.delete.bind(api, '/admin/agents'), 'Free agents cleared');
    if (response) setSummary(response.result.deleted + ' free agents removed');
  }
  return (
    <>
      <section className="panel stack">
        <div className="row">
          <h2>Spawn agents</h2>
          <span className="score">
            {settings.sideKm} × {settings.sideKm} km
          </span>
        </div>
        <form className="filters" onSubmit={submit}>
          <label>
            Latitude
            <input
              name="lat"
              type="number"
              step="any"
              min="-85"
              max="85"
              required
              value={center.lat}
              onChange={edit}
            />
          </label>
          <label>
            Longitude
            <input
              name="lng"
              type="number"
              step="any"
              min="-180"
              max="180"
              required
              value={center.lng}
              onChange={edit}
            />
          </label>

          <label>
            Agents
            <input name="count" type="number" min="1" required defaultValue="5" />
          </label>
          <button type="button" onClick={locate} disabled={busy || locating}>
            {locating ? 'Locating…' : 'Use my location'}
          </button>
          <button className="action" disabled={busy || locating}>
            {busy ? 'Working…' : 'Spawn agents'}
          </button>
        </form>
        {summary && <strong role="status">{summary}</strong>}
      </section>

      <div className="row panel">
        <p>Offered and busy agents keep their assignments.</p>
        <button onClick={clear} disabled={busy}>
          Clear free agents
        </button>
      </div>
    </>
  );
}
// Manage only generated reviews, preserving real customer feedback.
export function Demo() {
  const { busy, run } = useAction();
  const [summary, setSummary] = useState('');
  // Seed active restaurants or remove only synthetic records.
  async function change(clear) {
    if (clear && !window.confirm('Clear all demo reviews? Customer reviews will remain.'))
      return;
    const response = await run(
      clear
        ? api.delete.bind(api, '/admin/demo/reviews')
        : api.post.bind(api, '/admin/demo/seed-reviews', {}),
      'Demo reviews updated',
    );
    if (response)
      setSummary(
        clear
          ? response.result.deleted + ' reviews cleared'
          : response.result.created + ' reviews added',
      );
  }
  return (
    <section className="panel stack">
      <h2>Demo reviews</h2>
      <p>
        Generate sample ratings for active restaurants. Clearing them keeps real customer
        reviews.
      </p>
      <div className="choices">
        <button className="action" disabled={busy} onClick={change.bind(null, false)}>
          Seed demo reviews
        </button>
        <button disabled={busy} onClick={change.bind(null, true)}>
          Clear demo reviews
        </button>
      </div>
      <strong role="status">{summary}</strong>
    </section>
  );
}
