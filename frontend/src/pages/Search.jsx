import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, Star, Clock, Filter } from 'lucide-react';
import api from '../api/axios';
import { motion } from 'framer-motion';

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  
  const query = searchParams.get('q') || '';
  const isVeg = searchParams.get('isVeg') === 'true';
  const sort = searchParams.get('sortBy') || 'rating';

  const fetchResults = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.append('q', query);
      if (isVeg) params.append('isVeg', 'true');
      if (sort) params.append('sortBy', sort);
      
      const res = await api.get(`/restaurants/search?${params.toString()}`);
      setRestaurants(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchResults();
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [query, isVeg, sort]);

  const handleSearchChange = (e) => {
    setSearchParams(prev => {
      prev.set('q', e.target.value);
      return prev;
    });
  };

  const toggleVeg = () => {
    setSearchParams(prev => {
      if (isVeg) prev.delete('isVeg');
      else prev.set('isVeg', 'true');
      return prev;
    });
  };

  const handleSort = (e) => {
    setSearchParams(prev => {
      prev.set('sortBy', e.target.value);
      return prev;
    });
  };

  const suggestions = restaurants.flatMap(r => 
    (r.matchedItems || []).map(item => ({ ...item, restaurantId: r._id, restaurantName: r.name }))
  );

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, scale: 0.95 },
    show: { opacity: 1, scale: 1 }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      <motion.div 
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="flex flex-col md:flex-row gap-4 mb-8 bg-gray-800 p-4 rounded-2xl border border-gray-700 shadow-lg"
      >
        <div className="relative flex-grow">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <SearchIcon className="text-gray-400" size={20} />
          </div>
          <input
            type="text"
            placeholder="Search for restaurants, cuisines, or dishes..."
            className="w-full pl-12 pr-4 py-3.5 bg-gray-900 rounded-xl border border-gray-700 focus:ring-2 focus:ring-primary focus:border-transparent outline-none shadow-inner text-gray-100 text-lg transition-all"
            value={query}
            onChange={handleSearchChange}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setTimeout(() => setIsFocused(false), 200)}
          />
          
          {/* Autocomplete Dropdown */}
          {isFocused && query.length > 0 && suggestions.length > 0 && (
            <div className="absolute z-50 w-full mt-2 bg-gray-800 border border-gray-700 rounded-xl shadow-2xl overflow-hidden max-h-80 overflow-y-auto">
              <p className="px-4 py-2 text-xs font-bold text-gray-500 uppercase tracking-wider bg-gray-900/50">Dishes & Items</p>
              {suggestions.map((item, idx) => (
                <Link 
                  to={`/restaurant/${item.restaurantId}`} 
                  key={`${item._id}-${idx}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-gray-700 transition-colors border-b border-gray-700 last:border-0"
                >
                  <div className="w-10 h-10 bg-gray-900 rounded-lg overflow-hidden shrink-0">
                    <img 
                      src={item.image || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=100&q=80"} 
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-grow min-w-0">
                    <p className="text-sm font-bold text-gray-100 truncate">{item.name}</p>
                    <p className="text-xs text-gray-400 truncate">from {item.restaurantName}</p>
                  </div>
                  <p className="text-sm font-semibold text-primary shrink-0">₹{item.price}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="flex gap-4">
          <button 
            onClick={toggleVeg}
            className={`px-5 py-3 rounded-xl border-2 font-bold flex items-center gap-2 transition-all ${isVeg ? 'bg-green-500/10 border-green-500 text-green-400 shadow-[0_0_15px_rgba(34,197,94,0.2)]' : 'bg-gray-900 border-gray-700 text-gray-400 hover:border-gray-500'}`}
          >
            <span className={`w-3 h-3 rounded-sm border-2 ${isVeg ? 'border-green-400 bg-green-500' : 'border-gray-500'}`}></span>
            Pure Veg
          </button>
          
          <div className="relative">
            <select 
              value={sort}
              onChange={handleSort}
              className="appearance-none bg-gray-900 border-2 border-gray-700 text-gray-300 py-3 pl-5 pr-12 rounded-xl outline-none focus:ring-2 focus:ring-primary focus:border-transparent h-full font-bold transition-all cursor-pointer"
            >
              <option value="rating">Sort by Rating</option>
              <option value="deliveryTime">Delivery Time</option>
              <option value="popularity">Popularity</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-gray-400">
              <Filter size={18} />
            </div>
          </div>
        </div>
      </motion.div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-64 bg-gray-800 animate-pulse rounded-2xl border border-gray-700"></div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-20 text-gray-500 text-xl font-medium">
          No restaurants found matching your criteria.
        </motion.div>
      ) : (
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6"
        >
          {restaurants.map((restaurant) => (
            <motion.div variants={itemVariants} key={restaurant._id}>
              <Link to={`/restaurant/${restaurant._id}`} className="group block h-full">
                <div className="bg-gray-800 rounded-2xl overflow-hidden shadow-lg hover:shadow-primary/20 transition-all border border-gray-700 h-full flex flex-col group-hover:-translate-y-1">
                  <div className="h-40 bg-gray-700 relative overflow-hidden">
                    <img 
                      src={restaurant.image || "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=500&q=80"} 
                      alt={restaurant.name}
                      className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
                    />
                  </div>
                  <div className="p-5 flex flex-col flex-grow">
                    <h3 className="font-bold text-xl text-gray-100 mb-2 truncate group-hover:text-primary transition-colors">{restaurant.name}</h3>
                    <div className="flex items-center gap-1 text-sm font-semibold text-gray-300 mb-3">
                      <div className="bg-green-500/20 text-green-400 px-2 py-1 rounded-md flex items-center gap-1">
                        <Star size={12} className="fill-current" />
                        <span>{restaurant.rating}</span>
                      </div>
                      <span className="text-gray-600 mx-1">•</span>
                      <div className="flex items-center text-gray-400 bg-gray-700/50 px-2 py-1 rounded-md">
                        <Clock size={14} className="mr-1" />
                        <span>{restaurant.avgDeliveryTime} mins</span>
                      </div>
                    </div>
                    <p className="text-sm text-gray-400 truncate mb-1">
                      {restaurant.cuisine?.join(', ')}
                    </p>
                    
                    {restaurant.matchedItems && restaurant.matchedItems.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-gray-700">
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Item Matches:</p>
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 bg-gray-900 rounded-lg overflow-hidden shrink-0">
                            <img 
                              src={restaurant.matchedItems[0].image || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=100&q=80"} 
                              alt={restaurant.matchedItems[0].name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-gray-200 truncate">{restaurant.matchedItems[0].name}</p>
                            <p className="text-sm font-semibold text-primary">₹{restaurant.matchedItems[0].price}</p>
                          </div>
                        </div>
                        {restaurant.matchedItems.length > 1 && (
                          <p className="text-xs text-gray-500 mt-2 italic">+ {restaurant.matchedItems.length - 1} more matches</p>
                        )}
                      </div>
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
