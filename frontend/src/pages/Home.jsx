import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Star, Clock, Search, ShoppingBag, Map, ShieldAlert, Navigation } from 'lucide-react';
import useAuthStore from '../store/useAuthStore';
import api from '../api/axios';
import { motion } from 'framer-motion';

export default function Home() {
  const { user } = useAuthStore();
  const [restaurants, setRestaurants] = useState([]);
  const [strategy, setStrategy] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchRestaurants = async () => {
      try {
        setLoading(true);
        if (user) {
          const res = await api.get(`/restaurants/recommendations/${user.id}`);
          setRestaurants(res.data.data);
          setStrategy(res.data.strategy);
        } else {
          const res = await api.get('/restaurants/search?limit=10&sortBy=popularity');
          setRestaurants(res.data.data);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchRestaurants();
  }, [user]);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Hero / Quick Tasks Dashboard */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-12 bg-gradient-to-br from-gray-800 to-gray-900 p-8 rounded-3xl border border-gray-700 shadow-2xl relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-64 h-64 bg-primary/20 rounded-full blur-3xl"></div>
        <h1 className="text-4xl font-extrabold text-white mb-2 relative z-10">
          Hello, {user?.name || user?.role || 'Guest'}! 🍕
        </h1>
        <p className="text-gray-400 mb-8 relative z-10 text-lg">What would you like to do today?</p>

        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-2 md:grid-cols-4 gap-4 relative z-10"
        >
          <motion.div variants={itemVariants} onClick={() => navigate('/search')} className="cursor-pointer bg-gray-800/80 hover:bg-gray-700 border border-gray-700 p-6 rounded-2xl flex flex-col items-center justify-center gap-3 transition-colors group">
            <div className="bg-blue-500/20 text-blue-400 p-4 rounded-full group-hover:scale-110 transition-transform">
              <Search size={28} />
            </div>
            <span className="font-semibold text-gray-200">Search Food</span>
          </motion.div>

          <motion.div variants={itemVariants} onClick={() => navigate('/cart')} className="cursor-pointer bg-gray-800/80 hover:bg-gray-700 border border-gray-700 p-6 rounded-2xl flex flex-col items-center justify-center gap-3 transition-colors group">
            <div className="bg-orange-500/20 text-orange-400 p-4 rounded-full group-hover:scale-110 transition-transform">
              <ShoppingBag size={28} />
            </div>
            <span className="font-semibold text-gray-200">Your Cart</span>
          </motion.div>

          {user?.role === 'admin' && (
            <motion.div variants={itemVariants} onClick={() => navigate('/admin')} className="cursor-pointer bg-gray-800/80 hover:bg-gray-700 border border-gray-700 p-6 rounded-2xl flex flex-col items-center justify-center gap-3 transition-colors group">
              <div className="bg-red-500/20 text-red-400 p-4 rounded-full group-hover:scale-110 transition-transform">
                <ShieldAlert size={28} />
              </div>
              <span className="font-semibold text-gray-200">Fraud Queue</span>
            </motion.div>
          )}

          {user?.role === 'delivery' && (
            <motion.div variants={itemVariants} onClick={() => navigate('/delivery')} className="cursor-pointer bg-gray-800/80 hover:bg-gray-700 border border-gray-700 p-6 rounded-2xl flex flex-col items-center justify-center gap-3 transition-colors group">
              <div className="bg-green-500/20 text-green-400 p-4 rounded-full group-hover:scale-110 transition-transform">
                <Navigation size={28} />
              </div>
              <span className="font-semibold text-gray-200">Deliveries</span>
            </motion.div>
          )}
        </motion.div>
      </motion.div>

      {/* Recommendations Section */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-gray-100 mb-2">
            {strategy === 'personalized' ? 'Recommended For You' : 'Top Restaurants'}
          </h2>
          <p className="text-gray-400">
            {strategy === 'personalized' 
              ? 'Based on your past orders, you might like these.' 
              : 'Explore the most popular spots around you.'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-56 bg-gray-800 animate-pulse rounded-2xl border border-gray-700"></div>
          ))}
        </div>
      ) : (
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="flex flex-col gap-8"
        >
          {restaurants.map((restaurant) => (
            <motion.div variants={itemVariants} key={restaurant._id}>
              <Link to={`/restaurant/${restaurant._id}`} className="group block">
                <div className="bg-gray-800 rounded-2xl overflow-hidden shadow-lg hover:shadow-primary/20 transition-all border border-gray-700 flex flex-col md:flex-row group-hover:-translate-y-1">
                  
                  {/* Left Side: Restaurant Details */}
                  <div className="flex md:w-5/12 h-48 md:h-56 shrink-0 relative">
                    <div className="w-2/5 md:w-1/2 h-full bg-gray-700 relative overflow-hidden shrink-0">
                      <img 
                        src={restaurant.image || "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=500&q=80"} 
                        alt={restaurant.name}
                        className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
                      />
                    </div>
                    <div className="w-3/5 md:w-1/2 p-5 flex flex-col justify-center bg-gray-800 z-10">
                      <h3 className="font-bold text-xl lg:text-2xl text-gray-100 mb-2 truncate group-hover:text-primary transition-colors">{restaurant.name}</h3>
                      <div className="flex items-center gap-2 text-sm font-semibold text-gray-300 mb-3">
                        <div className="bg-green-500/20 text-green-400 px-2 py-1 rounded-md flex items-center gap-1">
                          <Star size={12} className="fill-current" />
                          <span>{restaurant.rating}</span>
                        </div>
                        <span className="text-gray-600">•</span>
                        <div className="flex items-center text-gray-400">
                          <Clock size={14} className="mr-1" />
                          <span>{restaurant.avgDeliveryTime} mins</span>
                        </div>
                      </div>
                      <p className="text-sm text-gray-400 line-clamp-2">
                        {restaurant.cuisine?.join(', ')}
                      </p>
                    </div>
                  </div>

                  {/* Right Side: Menu Items (Dishes) */}
                  <div className="md:w-7/12 p-4 md:p-6 flex gap-4 overflow-x-auto items-center bg-gray-900/40 border-t md:border-t-0 md:border-l border-gray-700 custom-scrollbar">
                    {restaurant.menuItems && restaurant.menuItems.length > 0 ? (
                      restaurant.menuItems.map(item => (
                        <div key={item._id} className="min-w-[150px] max-w-[150px] bg-gray-800 rounded-xl p-3 border border-gray-700 hover:border-gray-500 transition-colors shadow-sm">
                          <div className="w-full h-24 rounded-lg overflow-hidden mb-3 relative">
                            <img src={item.image || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80"} className="w-full h-full object-cover" alt={item.name} />
                            <div className={`absolute top-1 right-1 w-4 h-4 rounded-sm border-2 bg-white flex items-center justify-center ${item.isVeg ? 'border-green-500' : 'border-red-500'}`}>
                              <div className={`w-2 h-2 rounded-full ${item.isVeg ? 'bg-green-500' : 'bg-red-500'}`}></div>
                            </div>
                          </div>
                          <p className="text-sm font-bold text-gray-200 truncate mb-1" title={item.name}>{item.name}</p>
                          <p className="text-sm font-extrabold text-primary">₹{item.price}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-gray-500 italic text-sm m-auto">No items found</p>
                    )}
                  </div>

                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      )}
    </div>
  );
}
