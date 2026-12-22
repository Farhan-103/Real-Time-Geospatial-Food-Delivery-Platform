// Show a paginated owner queue with immediate order alerts and state-specific controls.
import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAction } from '../../hooks/useAction.js';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useSocketEvent } from '../../hooks/useSocketEvent.js';
import { get, Pager, Pending } from '../user/shared.jsx';
import { Summary } from '../user/Orders.jsx';

export const statuses = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'PICKED_UP',
  'DELIVERED',
  'REJECTED',
  'CANCELLED',
];
const actions = {
  PLACED: ['Accept', 'Reject'],
  ACCEPTED: ['Preparing'],
  PREPARING: ['Ready'],
};
// Keep actions limited to the transitions allowed by the kitchen.
export function KitchenActions({ order, reload }) {
  const { busy, run } = useAction(reload);
  // Send the action for this order only.
  function button(label) {
    // Let the owner confirm a rejection before making it final.
    function send() {
      if (label === 'Reject' && !window.confirm('Reject order #' + order.shortId + '?'))
        return;
      void run(
        api.post.bind(api, '/owner/orders/' + order.id + '/' + label.toLowerCase(), {}),
        'Order updated',
      );
    }
    return (
      <button
        key={label}
        className={label === 'Reject' ? '' : 'action'}
        disabled={busy}
        onClick={send}
      >
        {label}
      </button>
    );
  }
  return <div className="choices">{actions[order.status]?.map(button)}</div>;
}
// Merge a new order into the first page and avoid duplicates during reconnects.
function incoming(list, { order }) {
  if (list.meta.page !== 1) return list;
  for (const row of list.data) if (row.id === order.id) return list;
  return {
    ...list,
    data: [order, ...list.data].slice(0, list.meta.limit),
    meta: { ...list.meta, total: list.meta.total + 1 },
  };
}
const arrivals = { 'order:new': incoming };
// Apply transitions immediately while viewing the unfiltered queue.
function changed(list, { orderId, status }) {
  const data = [];
  for (const row of list.data) data.push(row.id === orderId ? { ...row, status } : row);
  return { ...list, data };
}
const allOrders = { ...arrivals, 'order:status': changed };
const filtered = {};
// Use server pagination and reload filtered pages when their membership changes.
export function Queue() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [fresh, setFresh] = useState('');
  const request = useSnapshot(
    '/owner/orders?page=' + page + (status ? '&status=' + status : ''),
    get,
    !status ? allOrders : status === 'PLACED' ? arrivals : filtered,
  );
  // Surface new arrivals even if the owner is looking at an older status.
  function alert({ order }) {
    setFresh(order.id);
  }
  useSocketEvent('order:new', alert);
  // A filtered transition can move an order across pages. Reconcile the page count.
  function transition({ orderId }) {
    if (fresh === orderId) setFresh('');
    if (status) request.retry();
  }
  useSocketEvent('order:status', transition);
  // Select the first page of the requested status.
  function select(value) {
    setStatus(value);
    setPage(1);
    setFresh('');
  }
  // Render a keyboard accessible status filter.
  function tab(value) {
    return (
      <button key={value} aria-pressed={value === status} onClick={select.bind(null, value)}>
        {value.replaceAll('_', ' ') || 'All'}
      </button>
    );
  }
  // Render only the first name and order summary, never an address.
  function card(order) {
    return (
      <article
        key={order.id}
        className={'panel stack ' + (order.id === fresh ? 'arrival' : '')}
      >
        <strong>
          {order.id === fresh ? 'New order · ' : ''}
          {order.customerName}
        </strong>
        <Summary order={order} />
        <KitchenActions order={order} reload={request.retry} />
      </article>
    );
  }
  const list = request.data;
  return (
    <>
      <h1>Orders</h1>
      <div className="tabs">{['', ...statuses].map(tab)}</div>
      {fresh && (page !== 1 || (status && status !== 'PLACED')) && (
        <button className="arrival" onClick={select.bind(null, 'PLACED')}>
          New order · View placed orders
        </button>
      )}
      {!list ? (
        <Pending request={request} />
      ) : (
        <>
          {list.data.length ? (
            <div className="cards">{list.data.map(card)}</div>
          ) : (
            <p>No orders in this view.</p>
          )}
          <Pager meta={list.meta} change={setPage} />
        </>
      )}
    </>
  );
}
