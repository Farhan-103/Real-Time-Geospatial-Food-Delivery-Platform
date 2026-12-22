// Keep the admin's six tools and live session notifications on one protected route.
import { useState } from 'react';
import { useSocketEvent } from '../../hooks/useSocketEvent.js';
import { Areas, Demo } from './Areas.jsx';
import { Lists } from './Lists.jsx';
import { Claims } from './Claims.jsx';
import { Overview } from './Overview.jsx';
const tabs = ['Restaurants', 'Claims', 'Agents', 'Orders', 'Demo', 'Map'];

// Remember incoming activity only for the lifetime of this signed-in console.
export default function Admin() {
  const [selected, setSelected] = useState('Restaurants');
  const [reviewing, setReviewing] = useState(false);
  const [pending, setPending] = useState(false);
  const [log, setLog] = useState([]);
  // Notify the admin when the claims tab is not visible.
  function claim() {
    if (selected !== 'Claims') setPending(true);
  }
  // Merge rapid events without losing entries between React renders.
  function activity({ event }) {
    // Bound the activity list and deduplicate repeated socket deliveries.
    function prepend(rows) {
      for (const row of rows) if (row.id === event.id) return rows;
      return [event, ...rows].slice(0, 20);
    }
    setLog(prepend);
  }
  useSocketEvent('claim:new', claim);
  useSocketEvent('assignment:log', activity);
  // Mount just the active tool and clear the unread claim indicator on entry.
  function tab(name) {
    // Switch to the chosen admin tool.
    function select() {
      setSelected(name);
      if (name === 'Claims') setPending(false);
    }
    return (
      <button
        key={name}
        disabled={reviewing}
        onClick={select}
        aria-pressed={selected === name}
      >
        {name}
        {pending && name === 'Claims' && ' · New'}
      </button>
    );
  }
  const pages = {
    Restaurants: <Lists />,
    Claims: <Claims setReviewing={setReviewing} />,
    Agents: <Areas />,
    Orders: <Lists orders />,
    Demo: <Demo />,
    Map: <Overview log={log} />,
  };
  return (
    <>
      <h1>Administration</h1>
      <div className="tabs">{tabs.map(tab)}</div>
      <section key={selected} className="stack">
        {pages[selected]}
      </section>
    </>
  );
}
