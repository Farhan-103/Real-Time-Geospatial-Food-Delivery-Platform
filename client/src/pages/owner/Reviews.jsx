// Render read-only reviews and the restaurant's server-calculated average.
import { useState } from 'react';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { get, Pager, Pending } from '../user/shared.jsx';
// Read the overall rating alongside one page of reviews.
async function load(page) {
  const [shop, reviews] = await Promise.all([
    get('/owner/restaurant'),
    get('/owner/reviews?page=' + page),
  ]);
  return { shop, ...reviews };
}
// Render the public author name and stars without edit controls.
function review(row) {
  return (
    <article className="panel stack" key={row.id}>
      <div className="row">
        <strong>
          {row.authorName} · {'★'.repeat(row.rating)}
        </strong>
        <time>{new Date(row.createdAt).toLocaleDateString()}</time>
      </div>
      <p>{row.comment}</p>
    </article>
  );
}
// Navigate the restaurant's incoming reviews.
export function Reviews() {
  const [page, setPage] = useState(1);
  const request = useSnapshot(page, load);
  const result = request.data;
  return (
    <>
      <h1>Reviews</h1>
      {!result ? (
        <Pending request={request} />
      ) : (
        <>
          <h2>
            ★ {result.shop.rating.toFixed(2)} · {result.shop.ratingCount}{' '}
            {result.shop.ratingCount === 1 ? 'review' : 'reviews'}
          </h2>
          {result.data.length ? result.data.map(review) : <p>No reviews yet.</p>}
          <Pager meta={result.meta} change={setPage} />
        </>
      )}
    </>
  );
}
