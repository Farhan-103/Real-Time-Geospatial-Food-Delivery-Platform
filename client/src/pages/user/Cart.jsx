// Review cart quantities and submit only item identifiers, counts and the delivery note.
import { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router';
import { api } from '../../api/client.js';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useToast } from '../../components/Toast.jsx';
import { get, money, Pending } from './shared.jsx';

// Display the saved delivery address and server-priced order confirmation.
export function Cart() {
  const { cart, change, save } = useOutletContext();
  const request = useSnapshot(cart && '/me/address', get);
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!cart)
    return (
      <>
        <h1>Cart</h1>
        <p>Your cart is empty.</p>
        <Link to="/search">Find restaurants →</Link>
      </>
    );
  const address = request.data?.address;
  let cents = 0;
  const items = [];
  for (const item of cart.items) {
    cents += Math.round(item.price * 100) * item.qty;
    items.push({ menuItemId: item.id, qty: item.qty });
  }
  // Change servings or remove the final serving of a dish.
  function line(item) {
    // Subtract a serving.
    function less() {
      change(cart, item, -1);
    }
    // Increase the serving count.
    function more() {
      change(cart, item, 1);
    }
    return (
      <div className="row dish" key={item.id}>
        <strong>
          {item.name} · {money(item.price * item.qty)}
        </strong>
        <div className="row">
          <button disabled={busy} aria-label={'Decrease ' + item.name} onClick={less}>
            −
          </button>
          {item.qty}
          <button disabled={busy} aria-label={'Increase ' + item.name} onClick={more}>
            +
          </button>
        </div>
      </div>
    );
  }
  // Keep the cart intact if stock, prices or the address cannot be confirmed.
  async function place(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const order = await api.post('/orders', {
        restaurantId: cart.id,
        items,
        addressNote: e.currentTarget.elements.note.value.trim(),
      });
      save(null);
      toast('Order placed · ' + money(order.totalAmount));
      navigate('/orders/' + order.id, { replace: true });
    } catch (error) {
      toast(error.message, true);
      setBusy(false);
    }
  }
  return (
    <>
      <h1>Cart</h1>
      <section className="panel stack">
        <Link to={'/restaurants/' + cart.id}>{cart.name}</Link>
        {cart.items.map(line)}
        <h2>Total · {money(cents / 100)}</h2>
      </section>
      {request.data === undefined ? (
        <Pending request={request} />
      ) : !address ? (
        <Link to="/">Set a delivery address →</Link>
      ) : (
        <form className="panel stack" onSubmit={place}>
          <h2>Deliver to</h2>
          <p>{address.text}</p>
          <label>
            Delivery note
            <textarea name="note" defaultValue={address.note} maxLength={500} />
          </label>
          <button disabled={busy} className="action">
            {busy ? 'Placing order…' : 'Place order'}
          </button>
        </form>
      )}
    </>
  );
}
