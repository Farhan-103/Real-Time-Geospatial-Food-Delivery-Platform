// Track a single order in its own socket room and display only its assigned map pins.
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useMapData } from '../../hooks/useMapData.js';
import { LiveMap } from '../../map/LiveMap.jsx';
import { Pending } from './shared.jsx';
import { Summary } from './Orders.jsx';
const steps = {
  PLACED: 'Placed',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY: 'Ready',
  PICKED_UP: 'On the way',
  DELIVERED: 'Delivered',
};
const terminal = ['CANCELLED', 'REJECTED', 'DELIVERED'];
// Read the order snapshot on entry and after reconnecting.
function load(id) {
  return api.get('/orders/' + id);
}
// Ignore other orders received through the customer's automatic user room.
function status(order, message) {
  return order.id === message.orderId ? { ...order, status: message.status } : order;
}
// Mark the accepted partner using the order event, independent of map visibility.
function partner(order, { orderId, agent }) {
  return order.id === orderId
    ? { ...order, assignment: { state: 'ASSIGNED', assignedAgent: agent } }
    : order;
}
// Show the assignment search and no-agent states.
function search(order, { orderId, state }) {
  return order.id === orderId ? { ...order, assignment: { state } } : order;
}
const events = {
  'order:status': status,
  'order:partner-assigned': partner,
  'order:assignment-state': search,
};
// Explain assignment separately from the kitchen's progress.
function message({ status, assignment }) {
  if (terminal.includes(status)) return steps[status] || status;
  if (status === 'PLACED') return 'Waiting for the restaurant';
  if (assignment.state === 'NO_AGENT') return 'No partner available yet';
  if (assignment.assignedAgent)
    return 'Partner ' + assignment.assignedAgent.code + ' assigned';
  return 'Finding a delivery partner…';
}
// Keep the order's original delivery point even if the customer has since moved.
function TrackingMap({ order }) {
  const request = useMapData(order.deliveryLocation);
  if (!request.data) return <Pending request={request} />;
  const agents = [];
  if (!terminal.includes(order.status))
    for (const a of request.data.agents)
      if (a.orderId === order.id && a.status !== 'FREE') agents.push(a);
  return (
    <LiveMap
      mode="tracking"
      sideKm={request.data.sideKm}
      center={order.deliveryLocation}
      restaurants={[order.restaurant]}
      agents={agents}
      highlightRestaurantId={order.restaurant.id}
    />
  );
}
// Render the live stepper and limit cancellation to eligible states.
export function Tracking() {
  const { id } = useParams();
  const request = useSnapshot(id, load, events, 'order');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const order = request.data;
  if (!order) return <Pending request={request} />;
  // Reload after the action in case the restaurant changed the status concurrently.
  async function cancel() {
    setBusy(true);
    try {
      await api.post('/orders/' + id + '/cancel', {});
      toast('Order cancelled');
    } catch (error) {
      toast(error.message, true);
    } finally {
      setBusy(false);
      request.retry();
    }
  }
  // Mark the current step for sighted and screen reader users.
  function step([key, title], index) {
    return (
      <li
        key={key}
        className={index <= Object.keys(steps).indexOf(order.status) ? 'done' : ''}
        aria-current={key === order.status ? 'step' : undefined}
      >
        {title}
      </li>
    );
  }
  return (
    <>
      <div className="row">
        <h1>Order tracking</h1>
        <Link to="/orders">My orders →</Link>
      </div>
      <div className="split">
        <article className="panel stack">
          <Summary order={order} />
          {steps[order.status] && <ol className="steps">{Object.entries(steps).map(step)}</ol>}
          <strong aria-live="polite">{message(order)}</strong>
          <p>{order.cancelReason}</p>
          <p>
            {order.addressText} {order.addressNote}
          </p>
          {['PLACED', 'ACCEPTED'].includes(order.status) && (
            <button disabled={busy} onClick={cancel}>
              Cancel order
            </button>
          )}
          {order.status === 'DELIVERED' && (
            <Link to="/orders">View ratings and reviews →</Link>
          )}
        </article>
        <TrackingMap order={order} />
      </div>
    </>
  );
}
