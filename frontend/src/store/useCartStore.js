import { create } from 'zustand';
import api from '../api/axios';

const useCartStore = create((set, get) => ({
  cart: null,
  isLoading: false,

  fetchCart: async () => {
    set({ isLoading: true });
    try {
      const res = await api.get('/cart');
      set({ cart: res.data.data, isLoading: false });
    } catch (err) {
      if (err.response?.status !== 404) {
        console.error("Cart fetch error:", err);
      }
      set({ cart: null, isLoading: false });
    }
  },

  addToCart: async (menuItemId, quantity, restaurantId) => {
    set({ isLoading: true });
    try {
      const res = await api.post('/cart', { menuItemId, quantity, restaurantId });
      set({ cart: res.data.data, isLoading: false });
      return true;
    } catch (err) {
      alert(err.response?.data?.message || 'Error adding to cart');
      set({ isLoading: false });
      return false;
    }
  },

  updateQuantity: async (itemId, quantity) => {
    set({ isLoading: true });
    try {
      const res = await api.put(`/cart/${itemId}`, { quantity });
      set({ cart: res.data.data, isLoading: false });
      return true;
    } catch (err) {
      alert(err.response?.data?.message || 'Error updating quantity');
      set({ isLoading: false });
      return false;
    }
  },

  clearCart: async () => {
    // Currently backend clears cart on order creation.
    // If we want manual clear, we need an endpoint, but local clear is fine.
    set({ cart: null });
  }
}));

export default useCartStore;
