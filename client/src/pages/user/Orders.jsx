// Show the customer's order history and collect a single review after delivery.
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { Pending, Pager, get, money } from './shared.jsx';

// Update the matching row without polling or affecting other orders.
function status(list, message) {
  const data = [];
  for (const row of list.data)
    data.push(row.id === message.orderId ? { ...row, status: message.status } : row);
  return { ...list, data };
}
const events = { 'order:status': status };
// Lock the selected rating after the server accepts it.
function Rating({ order, reload }) {
  const toast = useToast();
  const [value, setValue] = useState(0);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const rating = order.myRating || saved;
  if (rating) return <strong>Your rating · {'★'.repeat(rating)}</strong>;
  // Send just the selected stars and optional comment.
  async function send(e) {
    e.preventDefault();
    if (!value || busy) return;
    setBusy(true);
    try {
      await api.post('/orders/' + order.id + '/review', {
        rating: value,
        comment: e.currentTarget.elements.comment.value.trim(),
      });
      setSaved(value);
      toast('Thank you for your review!');
    } catch (error) {
      toast(error.message, true);
      if (error.code === 'ALREADY_REVIEWED') reload();
    } finally {
      setBusy(false);
    }
  }
  // Expose each star as a named keyboard button.
  function star(n) {
    // Select this many stars.
    function choose() {
      setValue(n);
    }
    return (
      <button
        type="button"
        key={n}
        disabled={busy}
        aria-label={n + ' stars'}
        aria-pressed={n === value}
        onClick={choose}
      >
        {n <= value ? '★' : '☆'}
      </button>
    );
  }
  return (
    <form onSubmit={send} className="stack">
      <strong>Rate this restaurant</strong>
      <div className="stars">{[1, 2, 3, 4, 5].map(star)}</div>
      <label>
        Comment (optional)
        <textarea maxLength={500} name="comment" />
      </label>
      <button disabled={busy || !value}>Submit rating</button>
    </form>
  );
}
// Summarize an immutable order using the server total and quantities.
export function Summary({ order }) {
  const rows = [];
  for (const line of order.items) rows.push(line.qty + ' × ' + line.name);
  return (
    <div className="stack">
      <div className="row">
        <strong>
          {order.restaurant.name} · #{order.shortId}
        </strong>
        <span className="score">{order.status.replaceAll('_', ' ')}</span>
      </div>
      <p>{rows.join(' · ')}</p>
      <strong>
        {money(order.totalAmount)} · {new Date(order.createdAt).toLocaleDateString()}
      </strong>
    </div>
  );
}
// Paginate the signed-in user's orders and keep statuses current over Socket.io.
export function Orders() {
  const [page, setPage] = useState(1);
  const request = useSnapshot('/orders/my?page=' + page, get, events);
  const result = request.data;
  // Offer a review only on completed orders.
  function row(order) {
    return (
      <article className="panel stack" key={order.id}>
        <Summary order={order} />
        <Link to={'/orders/' + order.id}>View order →</Link>
        {order.status === 'DELIVERED' && <Rating order={order} reload={request.retry} />}
      </article>
    );
  }
  return (
    <>
      <h1>My orders</h1>
      {!result ? (
        <Pending request={request} />
      ) : result.data.length ? (
        <>
          {result.data.map(row)}
          <Pager meta={result.meta} change={setPage} />
        </>
      ) : (
        <p>
          No orders yet. <Link to="/search">Find restaurants</Link>
        </p>
      )}
    </>
  );
}
