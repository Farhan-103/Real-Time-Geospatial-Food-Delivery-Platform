// Keep a single restaurant's cart in React and mirror it to this customer tab.
import { useState } from 'react';
import { Outlet } from 'react-router';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../components/Toast.jsx';

// Discard damaged browser data. The server still checks every submitted item.
function restore(key) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (
      !saved ||
      typeof saved.id !== 'string' ||
      typeof saved.name !== 'string' ||
      !Array.isArray(saved.items)
    )
      return null;
    for (const item of saved.items)
      if (
        !item ||
        typeof item.id !== 'string' ||
        typeof item.name !== 'string' ||
        !Number.isFinite(item.price) ||
        !Number.isInteger(item.qty) ||
        item.qty < 1 ||
        item.qty > 20
      )
        return null;
    return saved.items.length ? saved : null;
  } catch {
    return null;
  }
}
// Share cart actions across the nested customer pages.
export function Basket() {
  const { user } = useAuth();
  const key = 'cart.' + user.id;
  const [cart, setCart] = useState(restore.bind(null, key));
  const toast = useToast();
  // Save item names and prices for display only, never address details.
  function save(value) {
    setCart(value);
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  }
  // Enforce the same unit limits as the order service.
  function change(shop, item, delta) {
    const same = cart?.id === shop.id;
    if (
      cart &&
      !same &&
      !window.confirm(
        'Replace your cart from ' + cart.name + ' with items from ' + shop.name + '?',
      )
    )
      return false;
    let qty = delta,
      total = 0;
    const items = [];
    for (const line of same ? cart.items : []) {
      if (line.id === item.id) qty += line.qty;
      else {
        items.push(line);
        total += line.qty;
      }
    }
    if (qty > 20 || total + qty > 30) {
      toast('Limit of 20 per dish and 30 items per order.', true);
      return false;
    }
    if (qty > 0) items.push({ id: item.id, name: item.name, price: item.price, qty });
    save(items.length ? { id: shop.id, name: shop.name, items } : null);
    return true;
  }
  return <Outlet context={{ cart, change, save }} />;
}
