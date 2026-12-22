// Load details, grouped menu and recent reviews for a selected restaurant.
import { Link, useOutletContext, useParams } from 'react-router';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useToast } from '../../components/Toast.jsx';
import { get, Pending, money, Score } from './shared.jsx';

// Fetch independent sections together and use the latest reviews page.
async function details(id) {
  const base = '/restaurants/' + id;
  const [shop, menu, reviews] = await Promise.all([
    get(base),
    get(base + '/menu'),
    get(base + '/reviews?limit=5'),
  ]);
  return { shop, menu, reviews: reviews.data };
}
// Show the public first name, stars and optional review text.
function review(r) {
  return (
    <div key={r.id}>
      <b>
        {r.authorName} · {'★'.repeat(r.rating)}
      </b>
      <p>{r.comment}</p>
    </div>
  );
}
// Group available items by the categories supplied by the restaurant.
export function Restaurant() {
  const { id } = useParams();
  const request = useSnapshot(id, details);
  const { cart, change } = useOutletContext();
  const toast = useToast();
  if (!request.data) return <Pending request={request} />;
  const { shop, menu, reviews } = request.data;
  const groups = new Map();
  for (const item of menu) {
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }
  // Add a single serving, asking before replacing a different restaurant's cart.
  function dish(item) {
    // Confirm the cart change only when it succeeded.
    function add() {
      if (change(shop, item, 1)) toast(item.name + ' added to cart');
    }
    return (
      <div key={item.id} className="row dish">
        <div>
          <b>{item.name}</b> · {money(item.price)}
          {item.isVeg && ' · Veg'}
          <p>{item.description}</p>
        </div>
        <button disabled={!shop.isOpen} onClick={add}>
          Add to cart
        </button>
      </div>
    );
  }
  // Render one section for this category.
  function category([name, items]) {
    return (
      <section className="panel stack" key={name}>
        <h2>{name || 'Menu'}</h2>
        {items.map(dish)}
      </section>
    );
  }
  return (
    <>
      <div className="row">
        <h1>{shop.name}</h1>
        <Score shop={shop} />
      </div>
      <p>
        {shop.cuisines.join(' · ')} · {shop.avgDeliveryTime} min · {money(shop.priceForTwo)}{' '}
        for two
      </p>
      <p>{shop.description}</p>
      <div className="row">
        <Link to="/search">← Restaurants</Link>
        {cart && <Link to="/cart">View cart →</Link>}
      </div>
      {!shop.isOpen && <p>Currently closed</p>}
      {menu.length ? [...groups].map(category) : <p>No available dishes.</p>}
      <section className="panel stack">
        <h2>Latest reviews</h2>
        {reviews.length ? reviews.map(review) : <p>No reviews yet.</p>}
      </section>
    </>
  );
}
