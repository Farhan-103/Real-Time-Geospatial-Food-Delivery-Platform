// Find one unclaimed restaurant and submit contact details for admin review.
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client.js';
import { Field, Form } from '../../components/Form.jsx';
import { Icon } from '../../components/Icon.jsx';
// Keep search results and the selected restaurant local to this page.
export function Claim() {
  const [rows, setRows] = useState(null);
  const [shop, setShop] = useState(null);
  const [done, setDone] = useState(false);
  // Run a search only when the visitor submits the form.
  async function search({ q }) {
    setRows(null);
    setRows(await api.get('/claims/restaurants', { params: { q: q.trim() } }));
  }
  // Submit the selected id and contact information, then remove the form.
  async function claim(values) {
    await api.post('/claims', { restaurantId: shop.id, ...values });
    setDone(true);
  }
  // Render each match as a real button for keyboard selection.
  function choice(row) {
    return (
      <li key={row.id}>
        <button onClick={setShop.bind(null, row)}>
          <Icon name="shop" />
          {row.name}
          <Icon name="arrow" />
        </button>
      </li>
    );
  }
  return (
    <>
      {done ? (
        <>
          <h1>Claim submitted</h1>
          <p role="status">Your claim is pending admin approval.</p>
        </>
      ) : shop ? (
        <>
          <h1>Owner details</h1>
          <div className="selection">
            <strong>{shop.name}</strong>
            <button className="link" onClick={setShop.bind(null, null)}>
              Change
            </button>
          </div>
          <Form key="details" submit="Submit claim" action={claim} busy="Submitting…">
            <Field
              name="ownerName"
              label="Owner name"
              icon="user"
              minLength={2}
              maxLength={60}
              autoComplete="name"
            />
            <Field
              name="ownerEmail"
              label="Owner email"
              icon="mail"
              type="email"
              autoComplete="email"
            />
            <Field
              name="phone"
              label="Phone number"
              type="tel"
              icon="phone"
              minLength={6}
              maxLength={31}
              autoComplete="tel"
            />
            <Field name="note" label="Note (optional)" required={false} maxLength={300} />
          </Form>
        </>
      ) : (
        <>
          <h1>Claim your restaurant</h1>
          <p className="subtitle">Find your listing to request owner access.</p>
          <Form
            key="search"
            submit="Search restaurants"
            icon="search"
            busy="Searching…"
            action={search}
          >
            <Field
              name="q"
              label="Restaurant name"
              icon="shop"
              maxLength={200}
              placeholder="Enter a restaurant name"
            />
          </Form>
          {rows?.length === 0 && (
            <p role="status">No unclaimed restaurants found. Try another name.</p>
          )}
          {rows?.length > 0 && (
            <ul aria-label="Matching restaurants" className="matches">
              {rows.map(choice)}
            </ul>
          )}
        </>
      )}
      <p className="alternate">
        <Link to="/login">Back to sign in</Link>
      </p>
    </>
  );
}
