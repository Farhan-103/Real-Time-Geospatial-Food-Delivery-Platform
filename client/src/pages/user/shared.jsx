// Shared loading, pagination and restaurant summaries for customer pages.
import { Link } from 'react-router';
import { settings } from '../../config.js';
import { api } from '../../api/client.js';
import { useSnapshot } from '../../hooks/useSnapshot.js';

// Format a server price without changing the stored amount.
export function money(value) {
  return settings.currency + value.toFixed(2);
}
// Fetch a URL with the authenticated API client.
export function get(path) {
  return api.get(path);
}
// Render a failed request with a retry, or the initial loading state.
export function Pending({ request }) {
  return request.error ? (
    <div role="alert">
      {request.error.message}{' '}
      <button className="link" onClick={request.retry}>
        Try again
      </button>
    </div>
  ) : (
    <p role="status">Loading…</p>
  );
}
// Step through a server result set without requesting pages past the end.
export function Pager({ meta: { page, limit, total }, change }) {
  // Move one page back.
  function back() {
    change(page - 1);
  }
  // Move one page forward.
  function next() {
    change(page + 1);
  }
  if (total <= limit) return null;
  return (
    <div className="row">
      <button disabled={page === 1} onClick={back}>
        Previous
      </button>
      Page {page} of {Math.ceil(total / limit)}
      <button disabled={page * limit >= total} onClick={next}>
        Next
      </button>
    </div>
  );
}
// Distinguish an unrated restaurant from a low score.
export function Score({ shop }) {
  return (
    <span className="score">
      {shop.ratingCount
        ? '★ ' + shop.rating.toFixed(1) + ' (' + shop.ratingCount + ')'
        : 'New'}
    </span>
  );
}
// Present a restaurant with the same details in results and recommendations.
export function card(shop) {
  return (
    <Link className="panel food" key={shop.id} to={'/restaurants/' + shop.id}>
      <div className="row">
        <strong>{shop.name}</strong>
        <Score shop={shop} />
      </div>
      <p>{shop.cuisines.join(' · ')}</p>
      <small>
        {shop.avgDeliveryTime} min · {money(shop.priceForTwo)} for two{' '}
        {Number.isFinite(shop.distanceMeters) &&
          ' · ' + (shop.distanceMeters / 1000).toFixed(1) + ' km'}
      </small>
    </Link>
  );
}
// Refresh recommendations whenever a different saved delivery location is chosen.
export function Recommended({ center }) {
  const request = useSnapshot('/restaurants/recommended?' + new URLSearchParams(center), get);
  return (
    <section className="stack">
      <div className="row">
        <h2>Recommended near you</h2>
        <Link to="/search">Browse all →</Link>
      </div>
      {!request.data ? (
        <Pending request={request} />
      ) : request.data.length ? (
        <div className="strip">{request.data.map(card)}</div>
      ) : (
        <p>No open restaurants nearby yet.</p>
      )}
    </section>
  );
}
