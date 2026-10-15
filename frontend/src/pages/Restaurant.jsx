import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Star, Clock } from 'lucide-react';
import api from '../api/axios';
import useCartStore from '../store/useCartStore';
import { motion } from 'framer-motion';

export default function Restaurant() {
  const { id } = useParams();
  const [restaurant, setRestaurant] = useState(null);
  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const { cart, fetchCart, addToCart, updateQuantity, isLoading: cartLoading } = useCartStore();

  useEffect(() => {
    fetchCart();
    const fetchRestaurant = async () => {
      try {
        const res = await api.get(`/restaurants/${id}`);
        setRestaurant(res.data.data);
        
        const menuRes = await api.get(`/menu/${id}`);
        setMenu(menuRes.data.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchRestaurant();
  }, [id]);

  if (loading) {
    return <div className="container mx-auto px-4 py-8 max-w-4xl animate-pulse">
      <div className="h-48 bg-gray-800 rounded-3xl mb-8 border border-gray-700"></div>
      <div className="space-y-4">
        <div className="h-32 bg-gray-800 rounded-2xl border border-gray-700"></div>
        <div className="h-32 bg-gray-800 rounded-2xl border border-gray-700"></div>
      </div>
    </div>;
  }

  if (!restaurant) return <div className="text-center py-20 text-gray-400 text-xl">Restaurant not found</div>;

  return (
    <div className="container mx-auto px-4 py-8 pb-28 max-w-4xl">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gray-800 rounded-3xl shadow-xl border border-gray-700 p-8 mb-10 flex flex-col md:flex-row justify-between md:items-center relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
        
        <div className="relative z-10">
          <h1 className="text-4xl font-extrabold text-white mb-3 tracking-tight">{restaurant.name}</h1>
          <p className="text-gray-400 mb-2 font-medium text-lg">{restaurant.cuisine?.join(', ')}</p>
          <p className="text-gray-500 mb-6">{restaurant.address}, {restaurant.city}</p>
          
          <div className="flex items-center gap-6 text-sm font-bold text-gray-300">
            <div className="flex items-center gap-2 bg-gray-900/50 px-4 py-2 rounded-lg border border-gray-700">
              <div className="bg-green-500/20 text-green-400 p-1.5 rounded-md flex items-center justify-center">
                <Star size={14} className="fill-current" />
              </div>
              <span className="text-base">{restaurant.rating}</span>
            </div>
            <div className="flex items-center gap-2 bg-gray-900/50 px-4 py-2 rounded-lg border border-gray-700">
              <div className="text-blue-400">
                <Clock size={16} />
              </div>
              <span className="text-base">{restaurant.avgDeliveryTime} mins</span>
            </div>
          </div>
        </div>
      </motion.div>

      <h2 className="text-2xl font-extrabold text-white mb-6 flex items-center gap-2">
        <span className="w-8 h-1 bg-primary rounded-full"></span>
        Menu Items
      </h2>
      
      {menu.length === 0 ? (
        <p className="text-gray-500 text-center py-10 bg-gray-800 rounded-2xl border border-gray-700">No menu items found.</p>
      ) : (
        <div className="space-y-6">
          {menu.map((item, index) => (
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.1 }}
              key={item._id} 
              className="bg-gray-800 rounded-2xl shadow-lg hover:shadow-xl hover:bg-gray-750 transition-all border border-gray-700 p-6 flex justify-between items-center group"
            >
              <div className="pr-4">
                <div className={`w-5 h-5 rounded-md border-2 mb-3 flex items-center justify-center ${item.isVeg ? 'border-green-500' : 'border-red-500'}`}>
                  <div className={`w-2.5 h-2.5 rounded-full ${item.isVeg ? 'bg-green-500' : 'bg-red-500'}`}></div>
                </div>
                <h3 className="text-xl font-bold text-gray-100 mb-1">{item.name}</h3>
                <p className="font-semibold text-gray-300 text-lg mb-2">₹{item.price}</p>
                {item.description && <p className="text-gray-400 text-sm max-w-lg line-clamp-2 leading-relaxed">{item.description}</p>}
              </div>
              
              <div className="relative shrink-0 ml-4">
                <div className="w-36 h-28 bg-gray-900 rounded-xl overflow-hidden shadow-inner border border-gray-700">
                  <img src={item.image || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80"} alt={item.name} className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-110 transition-transform duration-500" />
                </div>
                {(() => {
                  const cartItem = cart?.items?.find(i => (i.menuItem._id || i.menuItem) === item._id);
                  if (cartItem) {
                    return (
                      <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 bg-gray-900 border-2 border-primary rounded-xl shadow-lg flex items-center overflow-hidden">
                        <button 
                          onClick={() => updateQuantity(cartItem._id, cartItem.quantity - 1)}
                          disabled={cartLoading}
                          className="px-3 py-2 text-primary hover:bg-primary/20 font-bold disabled:opacity-50 transition-colors"
                        >
                          -
                        </button>
                        <span className="px-2 font-extrabold text-white text-sm w-6 text-center">{cartItem.quantity}</span>
                        <button 
                          onClick={() => updateQuantity(cartItem._id, cartItem.quantity + 1)}
                          disabled={cartLoading}
                          className="px-3 py-2 text-primary hover:bg-primary/20 font-bold disabled:opacity-50 transition-colors"
                        >
                          +
                        </button>
                      </div>
                    );
                  }
                  return (
                    <button 
                      onClick={() => addToCart(item._id, 1, restaurant._id)}
                      disabled={cartLoading}
                      className="absolute -bottom-4 left-1/2 -translate-x-1/2 bg-gray-900 text-primary font-extrabold border-2 border-primary px-8 py-2 rounded-xl shadow-lg hover:bg-primary hover:text-white transition-all uppercase text-sm tracking-wider disabled:opacity-50"
                    >
                      Add
                    </button>
                  );
                })()}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Sticky Bottom Cart Bar */}
      {cart && cart.items?.length > 0 && (cart.restaurant === id || cart.restaurant?._id === id) && (
        <motion.div 
          initial={{ y: 100 }}
          animate={{ y: 0 }}
          className="fixed bottom-0 left-0 right-0 p-4 z-50 pointer-events-none"
        >
          <div className="container mx-auto max-w-4xl">
            <div className="bg-primary shadow-[0_-5px_20px_rgba(252,128,25,0.3)] rounded-2xl p-4 flex justify-between items-center pointer-events-auto">
              <div className="text-white">
                <p className="font-extrabold text-lg">
                  {cart.items.reduce((acc, item) => acc + item.quantity, 0)} {cart.items.reduce((acc, item) => acc + item.quantity, 0) === 1 ? 'Item' : 'Items'} | ₹{cart.totalAmount}
                </p>
                <p className="text-primary-100 text-sm font-medium opacity-90">Extra charges may apply</p>
              </div>
              <button 
                onClick={() => window.location.href = '/cart'}
                className="bg-white text-primary px-6 py-2 rounded-xl font-extrabold uppercase text-sm tracking-wider hover:bg-gray-100 transition-colors shadow-lg"
              >
                View Cart
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
