// Edit the owner's saved profile and check every requirement before opening.
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client.js';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useAction } from '../../hooks/useAction.js';
import { Pending, get } from '../user/shared.jsx';
const path = '/owner/restaurant';
// Read the saved fields and whether at least one dish is available.
async function load() {
  const [shop, menu] = await Promise.all([get(path), get('/owner/menu')]);
  let available = false;
  for (const item of menu) if (item.isAvailable) available = true;
  return { shop, available };
}
// Turn a comma-separated draft into unique, normalized cuisine chips.
function labels(text) {
  const values = new Set();
  for (const part of text.split(',')) if (part.trim()) values.add(part.trim().toLowerCase());
  return [...values];
}
// Display one selected cuisine.
function chip(label) {
  return (
    <span className="score" key={label}>
      {label}
    </span>
  );
}
// Edit a restaurant while showing readiness based on saved values only.
function Details({ shop, available, reload }) {
  const { busy, run } = useAction(reload);
  const [text, setText] = useState(shop.cuisines.join(', '));
  const checks = [
    ['Choose a cuisine', shop.cuisines.length > 0],
    ['Set a price for two', shop.priceForTwo > 0],
    ['Set delivery time', shop.avgDeliveryTime > 0],
    ['Make a dish available', available],
  ];
  const list = [];
  let complete = true;
  for (const [label, ok] of checks) {
    if (!ok) complete = false;
    list.push(
      <li key={label}>
        {ok ? '✓' : '○'} {label}
      </li>,
    );
  }
  // Preview changes before saving the profile.
  function edit(e) {
    setText(e.target.value);
  }
  // Convert numeric fields to the strict API input types.
  function save(e) {
    e.preventDefault();
    const fields = e.currentTarget.elements;
    const body = {
      description: fields.description.value,
      cuisines: labels(text),
      priceForTwo: fields.price.valueAsNumber,
      avgDeliveryTime: fields.minutes.valueAsNumber,
    };
    void run(api.patch.bind(api, path, body), 'Profile saved');
  }
  // Publish the saved profile after the server rechecks eligibility.
  function publish() {
    void run(api.post.bind(api, path + '/go-live', {}), 'Restaurant is live');
  }
  // Toggle taking orders without changing the saved menu.
  function toggle() {
    void run(
      api.patch.bind(api, path + '/open', { isOpen: !shop.isOpen }),
      shop.isOpen ? 'Restaurant closed' : 'Restaurant opened',
    );
  }
  return (
    <div className="split">
      <form className="panel stack" onSubmit={save}>
        <div className="row">
          <h2>{shop.name}</h2>
          <span className="score">{shop.status}</span>
        </div>
        <label>
          Description
          <textarea name="description" maxLength={500} defaultValue={shop.description} />
        </label>
        <label>
          Cuisines (comma separated)
          <input value={text} onChange={edit} />
        </label>
        {shop.osmCuisine && <p>OpenStreetMap suggestion · {shop.osmCuisine}</p>}
        <div className="choices">{labels(text).map(chip)}</div>
        <div className="filters">
          <label>
            Price for two
            <input
              type="number"
              required
              name="price"
              min="0"
              step="0.01"
              defaultValue={shop.priceForTwo}
            />
          </label>
          <label>
            Delivery time (minutes)
            <input
              type="number"
              name="minutes"
              required
              min="0"
              step="any"
              defaultValue={shop.avgDeliveryTime}
            />
          </label>
        </div>
        <button className="action" disabled={busy}>
          Save profile
        </button>
      </form>
      <aside className="panel stack">
        <h2>Go Live checklist</h2>
        <p>Based on your saved profile and menu</p>
        <ul className="checks">{list}</ul>
        <Link to="/owner/menu">Manage menu →</Link>
        {shop.status === 'ACTIVE' ? (
          <button disabled={busy} onClick={toggle}>
            {shop.isOpen ? 'Close restaurant' : 'Open restaurant'}
          </button>
        ) : shop.status === 'APPROVED' ? (
          <button disabled={busy || !complete} onClick={publish}>
            Go Live
          </button>
        ) : (
          <p>Contact the administrator about your account status.</p>
        )}
      </aside>
    </div>
  );
}
// Reload saved fields on entry, reconnect and after changes.
export default function Profile() {
  const request = useSnapshot(path, load);
  return (
    <>
      <h1>Profile</h1>
      {request.data ? (
        <Details {...request.data} reload={request.retry} />
      ) : (
        <Pending request={request} />
      )}
    </>
  );
}
