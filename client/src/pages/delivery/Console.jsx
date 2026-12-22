// Manage offers and active jobs for the shared delivery account without polling.
import { api } from '../../api/client.js';
import { useAction } from '../../hooks/useAction.js';
import { useCountdown } from '../../hooks/useCountdown.js';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useSocketEvent } from '../../hooks/useSocketEvent.js';
import { get, Pending, money } from '../user/shared.jsx';

// Remove one specific offer without dropping a replacement on the same order.
function expired(state, { orderId, agentId }) {
  const offers = [];
  for (const row of state.offers)
    if (row.orderId !== orderId || row.agentId !== agentId) offers.push(row);
  return { ...state, offers };
}
// Keep only the latest offer for each order.
function incoming(state, { offer }) {
  const offers = [offer];
  for (const row of state.offers) if (row.orderId !== offer.orderId) offers.push(row);
  return { ...state, offers };
}
// Release a cancelled or completed task immediately.
function remove(state, { orderId }) {
  const active = [];
  for (const row of state.active) if (row.orderId !== orderId) active.push(row);
  return { ...state, active };
}
const events = { 'offer:new': incoming, 'offer:expired': expired, 'task:removed': remove };
// Use the server deadline and agent id so a late click cannot take the next offer.
export function Offer({ offer, reload }) {
  const seconds = useCountdown(offer.expiresAt);
  const { busy, run } = useAction(reload);
  if (!seconds) return null;
  // Submit the exact displayed offer to the shared console endpoint.
  function respond(action) {
    const { orderId, agentId, expiresAt } = offer;
    void run(
      api.post.bind(api, '/delivery/offers/' + orderId + '/' + action, { agentId, expiresAt }),
      action === 'accept' ? 'Delivery accepted' : 'Offer declined',
    );
  }
  return (
    <article className="panel stack arrival">
      <div className="row">
        <h2>Acting as {offer.agentCode}</h2>
        <strong role="timer">{seconds}s</strong>
      </div>
      <strong>
        {offer.restaurant.name} · #{offer.shortId}
      </strong>
      <p>
        {offer.distanceMeters} m away · {offer.itemsCount} items · {money(offer.totalAmount)}
      </p>
      <div className="choices">
        <button className="action" disabled={busy} onClick={respond.bind(null, 'accept')}>
          Accept
        </button>
        <button disabled={busy} onClick={respond.bind(null, 'decline')}>
          Decline
        </button>
      </div>
    </article>
  );
}
// Get the current kitchen state after joining the authorized order room.
function load(id) {
  return get('/orders/' + id);
}
// Listen only for this order's changes when multiple deliveries are active.
function status(order, message) {
  return order.id === message.orderId ? { ...order, status: message.status } : order;
}
const updates = { 'order:status': status };
// Keep pickup disabled until the kitchen reports READY.
export function DeliveryActions({ status, busy, send }) {
  const picked = status === 'PICKED_UP';
  const ready = status === 'READY';
  // Pass just the endpoint action, without the browser click event.
  function advance() {
    send(picked ? 'deliver' : 'pickup');
  }
  return (
    <button className="action" disabled={busy || (!picked && !ready)} onClick={advance}>
      {picked ? 'Delivered' : ready ? 'Picked up' : 'Waiting for the restaurant'}
    </button>
  );
}
// Show delivery details only on accepted tasks, never on offer cards.
function Task({ task, reload }) {
  const request = useSnapshot(task.orderId, load, updates, 'order');
  const { busy, run } = useAction(reload);
  // Advance this delivery and reconcile all shared tasks after the action.
  function send(action) {
    void run(
      api.post.bind(api, '/delivery/orders/' + task.orderId + '/' + action, {}),
      action === 'deliver' ? 'Order delivered' : 'Order picked up',
    );
  }
  // The task snapshot may already reflect pickup before the room event arrives.
  const stage =
    task.status === 'PICKED_UP' ? task.status : request.data?.status || task.status;
  return (
    <article className="panel stack">
      <div className="row">
        <h2>
          {task.agentCode} · #{task.shortId}
        </h2>
        <span className="score">{stage}</span>
      </div>
      <strong>{task.restaurantName}</strong>
      <p>{task.addressText}</p>
      {task.addressNote && <p>{task.addressNote}</p>}
      {request.error ? (
        <button onClick={request.retry}>Retry order details</button>
      ) : (
        <DeliveryActions busy={busy} status={stage} send={send} />
      )}
    </article>
  );
}
// Load all current tasks once and restore the list on socket reconnect.
export function Console() {
  const request = useSnapshot('/delivery/tasks', get, events);
  // Another open console can take an offer on behalf of the same agent.
  function taken({ reason }) {
    if (reason === 'TAKEN') request.retry();
  }
  // Remove completed tasks in other open tabs too.
  function completed({ status }) {
    if (status === 'DELIVERED') request.retry();
  }
  useSocketEvent('offer:expired', taken);
  useSocketEvent('order:status', completed);
  // Key each offer by its actual deadline so a retry gets a fresh countdown.
  function offer(row) {
    return (
      <Offer
        key={row.orderId + row.agentId + row.expiresAt}
        offer={row}
        reload={request.retry}
      />
    );
  }
  // Dedicate one tracked room to each accepted order.
  function task(row) {
    return <Task key={row.orderId} task={row} reload={request.retry} />;
  }
  const data = request.data;
  return (
    <>
      <h1>Delivery console</h1>
      {!data ? (
        <Pending request={request} />
      ) : (
        <div className="columns">
          <section className="stack">
            <h2>Offers</h2>
            <div className="stack offers">{data.offers.map(offer)}</div>
            <p className="no-offers">No open offers.</p>
          </section>
          <section className="stack">
            <h2>Active deliveries</h2>
            {data.active.length ? data.active.map(task) : <p>No active deliveries.</p>}
          </section>
        </div>
      )}
    </>
  );
}
