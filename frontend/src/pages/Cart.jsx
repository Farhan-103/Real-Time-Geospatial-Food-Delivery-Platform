import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useCartStore from '../store/useCartStore';
import api from '../api/axios';
import { motion } from 'framer-motion';
import { ShieldCheck, Truck, Zap } from 'lucide-react';

export default function Cart() {
  const { cart, fetchCart, updateQuantity, clearCart } = useCartStore();
  const [feeData, setFeeData] = useState(null);
  const [address, setAddress] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    fetchCart();
  }, []);

  const calculateFee = async () => {
    if (!cart || !cart.restaurant) return;
    try {
      const res = await api.post('/orders/calculate-delivery-fee', { restaurantId: cart.restaurant._id });
      setFeeData(res.data.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (cart) {
      calculateFee();
    }
  }, [cart]);

  const handlePlaceOrder = async () => {
    if (!address) {
      alert("Please enter delivery address");
      return;
    }
    setPlacingOrder(true);
    try {
      const res = await api.post('/orders/create', { deliveryAddress: address });
      clearCart();
      navigate(`/order/${res.data.data._id}`);
    } catch (err) {
      alert("Failed to place order: " + (err.response?.data?.message || err.message));
    } finally {
      setPlacingOrder(false);
    }
  };

  if (!cart || cart.items.length === 0) {
    return (
      <div className="container mx-auto py-32 text-center">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="inline-block">
          <div className="w-48 h-48 bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-6 border-4 border-gray-700">
            <span className="text-6xl">🛒</span>
          </div>
          <h2 className="text-2xl font-bold text-gray-300 mb-2">Your cart is empty</h2>
          <p className="text-gray-500 mb-6">Looks like you haven't added anything yet.</p>
          <button onClick={() => navigate('/')} className="bg-primary text-white font-bold py-3 px-8 rounded-lg hover:bg-orange-500 transition-colors">
            Browse Restaurants
          </button>
        </motion.div>
      </div>
    );
  }

  const itemsTotal = cart.items.reduce((acc, item) => acc + (item.menuItem.price * item.quantity), 0);

  return (
    <div className="container mx-auto px-4 py-8 max-w-5xl flex flex-col lg:flex-row gap-8">
      <motion.div 
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className="flex-grow bg-gray-800 p-8 rounded-3xl shadow-xl border border-gray-700"
      >
        <h2 className="text-3xl font-extrabold text-white mb-8">Checkout</h2>
        
        <div className="mb-10">
          <h3 className="font-semibold text-xl text-gray-200 mb-4 flex items-center gap-2">
            <Truck className="text-primary" /> Delivery Address
          </h3>
          <textarea 
            className="w-full p-4 bg-gray-900 border border-gray-600 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-white transition-all shadow-inner"
            rows="3"
            placeholder="Enter your complete delivery address..."
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          ></textarea>
        </div>
        
        <div>
          <h3 className="font-semibold text-xl text-gray-200 mb-4 border-b border-gray-700 pb-2">Order Items from <span className="text-primary">{cart.restaurant?.name}</span></h3>
          <div className="space-y-4">
            {cart.items.map(item => (
              <div key={item._id} className="flex justify-between items-center py-4 border-b border-gray-700/50">
                <div className="flex items-center gap-4">
                  <div className={`w-4 h-4 rounded-sm border-2 flex items-center justify-center shrink-0 ${item.menuItem.isVeg ? 'border-green-500' : 'border-red-500'}`}>
                    <div className={`w-2 h-2 rounded-full ${item.menuItem.isVeg ? 'bg-green-500' : 'bg-red-500'}`}></div>
                  </div>
                  <div>
                    <p className="font-semibold text-gray-100 text-lg mb-1">{item.menuItem.name}</p>
                    <div className="flex items-center border border-gray-600 rounded-lg w-fit overflow-hidden bg-gray-900">
                      <button 
                        onClick={() => updateQuantity(item._id, item.quantity - 1)}
                        className="px-3 py-1 text-gray-300 hover:bg-gray-700 hover:text-white transition-colors font-bold"
                      >
                        -
                      </button>
                      <span className="px-3 py-1 font-bold text-white text-sm bg-gray-800">{item.quantity}</span>
                      <button 
                        onClick={() => updateQuantity(item._id, item.quantity + 1)}
                        className="px-3 py-1 text-gray-300 hover:bg-gray-700 hover:text-white transition-colors font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
                <p className="font-bold text-gray-200 text-xl">₹{item.menuItem.price * item.quantity}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      <motion.div 
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        className="w-full lg:w-96 bg-gray-800 p-8 rounded-3xl shadow-xl border border-gray-700 h-fit sticky top-24"
      >
        <h3 className="font-extrabold text-2xl text-white mb-6">Bill Details</h3>
        <div className="space-y-4 mb-6 text-gray-300 border-b border-gray-700 pb-6">
          <div className="flex justify-between font-medium">
            <span>Item Total</span>
            <span>₹{itemsTotal}</span>
          </div>
          <div className="flex justify-between font-medium text-gray-100">
            <span className="flex items-center gap-2">
              Delivery Fee 
              {feeData?.appliedMultiplier > 1 && (
                <span className="text-xs bg-red-900/50 border border-red-800 text-red-400 px-2 py-1 rounded-md flex items-center gap-1 font-bold">
                  <Zap size={12} /> {feeData.appliedMultiplier}x Surge
                </span>
              )}
            </span>
            <span>₹{feeData ? feeData.finalFee : '...'}</span>
          </div>
        </div>
        <div className="flex justify-between font-black text-2xl text-white mb-8">
          <span>To Pay</span>
          <span className="text-primary">₹{itemsTotal + (feeData ? feeData.finalFee : 0)}</span>
        </div>
        
        <div className="bg-green-900/20 border border-green-800/50 p-4 rounded-xl mb-6 flex items-start gap-3">
          <ShieldCheck className="text-green-500 shrink-0 mt-1" />
          <p className="text-sm text-green-400 font-medium leading-relaxed">
            Secure checkout. Fraud detection engine is active to protect your account.
          </p>
        </div>

        <button 
          onClick={handlePlaceOrder}
          disabled={placingOrder || !feeData}
          className="w-full py-4 bg-primary text-white font-extrabold text-lg rounded-xl shadow-lg shadow-primary/30 hover:bg-orange-500 hover:shadow-primary/50 transition-all active:scale-95 disabled:opacity-50 disabled:active:scale-100"
        >
          {placingOrder ? 'Processing Securely...' : 'Place Order'}
        </button>
      </motion.div>
    </div>
  );
}
