// Render the real Leaflet component over a blank local tile for manual layout checks.
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { LiveMap } from '../src/map/LiveMap.jsx';
import { mapConfig } from '../src/map/mapConfig.js';
import '../src/styles/base.css';
import '../src/styles/customer.css';
mapConfig.tiles =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="256" height="256"%3E%3C/svg%3E';
const center = { lat: 20.12345, lng: 30.12345 };
const restaurant = {
  id: '1',
  name: 'Sample Kitchen',
  location: { lat: center.lat + 0.003, lng: center.lng - 0.003 },
};
// Simulate a status change and a narrow display while retaining the same map.
function Preview() {
  const [small, setSmall] = useState(false);
  const [busy, setBusy] = useState(false);
  // Simulate a phone layout without reloading the page.
  function resize() {
    setSmall(!small);
  }
  // Change the pin and line while retaining the agent identity.
  function accept() {
    setBusy(!busy);
  }
  const agents = [
    {
      id: 'a',
      code: 'D1',
      restaurant,
      status: busy ? 'BUSY' : 'OFFERED',
      location: { lat: center.lat - 0.003, lng: center.lng + 0.003 },
    },
  ];
  return (
    <main className="workspace" style={{ maxWidth: small ? 341 : 640, padding: 0 }}>
      <div className="row">
        <button onClick={resize}>Resize</button>
        <button onClick={accept}>Change status</button>
      </div>
      <LiveMap
        center={center}
        agents={agents}
        restaurants={[restaurant]}
        accuracyMeters={120}
      />
    </main>
  );
}
createRoot(document.getElementById('root')).render(<Preview />);
