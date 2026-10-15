import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Utensils, ClipboardList, TrendingUp, CheckCircle, Clock, Package, MapPin, Plus, Edit2, Trash2 } from 'lucide-react';
import api from '../api/axios';

export default function RestaurantOwnerDashboard() {
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'menu'
  const [restaurant, setRestaurant] = useState(null);
  const [orders, setOrders] = useState([]);
  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);

  // New Menu Item Form State
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [newItem, setNewItem] = useState({ name: '', price: '', description: '', isVeg: false, image: '' });

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      // 1. Get my restaurant
      const myRestRes = await api.get('/restaurants/my');
      const myRest = myRestRes.data.data;
      setRestaurant(myRest);

      // 2. Get my orders
      const ordersRes = await api.get('/orders/restaurant');
      setOrders(ordersRes.data.data || []);

      // 3. Get my menu
      const menuRes = await api.get(`/menu/${myRest._id}`);
      setMenu(menuRes.data.data || []);

    } catch (err) {
      console.error("Dashboard fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    
    // Auto-refresh orders every 10 seconds
    const interval = setInterval(() => {
      api.get('/orders/restaurant').then(res => setOrders(res.data.data || []));
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  const updateOrderStatus = async (orderId, newStatus) => {
    try {
      await api.put(`/orders/update-status/${orderId}`, { status: newStatus });
      // Update local state instantly
      setOrders(prev => prev.map(o => o._id === orderId ? { ...o, orderStatus: newStatus } : o));
    } catch (err) {
      alert("Failed to update status");
    }
  };

  const handleAddMenuItem = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/menu', { ...newItem, restaurant: restaurant._id, price: Number(newItem.price) });
      setMenu([...menu, res.data.data]);
      setIsAddingItem(false);
      setNewItem({ name: '', price: '', description: '', isVeg: false, image: '' });
    } catch (err) {
      alert("Failed to add item");
    }
  };

  const handleDeleteMenu = async (id) => {
    if (!window.confirm("Are you sure you want to delete this dish?")) return;
    try {
      await api.delete(`/menu/${id}`);
      setMenu(prev => prev.filter(m => m._id !== id));
    } catch (err) {
      alert("Failed to delete item");
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.1 } }
  };
  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8 flex justify-center items-center h-96">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-bold text-white mb-4">You don't have a registered restaurant</h2>
        <p className="text-gray-400">Please register your restaurant first.</p>
      </div>
    );
  }

  // Calculate stats
  const todayOrders = orders.filter(o => new Date(o.createdAt).toDateString() === new Date().toDateString());
  const todayRevenue = todayOrders.reduce((acc, curr) => acc + curr.totalAmount, 0);
  const pendingOrders = orders.filter(o => ['Pending', 'Confirmed', 'Preparing'].includes(o.orderStatus));

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      {/* Header Profile */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}
        className="bg-gray-800 rounded-3xl p-8 mb-8 border border-gray-700 shadow-xl flex flex-col md:flex-row items-center gap-8 relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
        <div className="w-32 h-32 rounded-2xl overflow-hidden shrink-0 border-4 border-gray-700 shadow-lg">
          <img src={restaurant.image || "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=500&q=80"} alt="Restaurant" className="w-full h-full object-cover" />
        </div>
        <div className="flex-grow text-center md:text-left z-10">
          <h1 className="text-4xl font-extrabold text-white tracking-tight mb-2">{restaurant.name}</h1>
          <p className="text-gray-400 font-medium text-lg flex items-center justify-center md:justify-start gap-2 mb-4">
            <MapPin size={18} className="text-primary" /> {restaurant.address}, {restaurant.city}
          </p>
          <div className="flex flex-wrap gap-4 justify-center md:justify-start">
            <div className="bg-gray-900/60 border border-gray-700 px-4 py-2 rounded-xl flex items-center gap-3">
              <ClipboardList className="text-blue-400" size={20} />
              <div>
                <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Today's Orders</p>
                <p className="text-xl font-extrabold text-white">{todayOrders.length}</p>
              </div>
            </div>
            <div className="bg-gray-900/60 border border-gray-700 px-4 py-2 rounded-xl flex items-center gap-3">
              <TrendingUp className="text-green-400" size={20} />
              <div>
                <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Today's Revenue</p>
                <p className="text-xl font-extrabold text-white">₹{todayRevenue}</p>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Tabs */}
      <div className="flex gap-4 mb-8">
        <button 
          onClick={() => setActiveTab('orders')}
          className={`flex-1 md:flex-none px-8 py-3 rounded-xl font-extrabold transition-all ${activeTab === 'orders' ? 'bg-primary text-white shadow-lg shadow-primary/30' : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'}`}
        >
          Live Orders {pendingOrders.length > 0 && <span className="ml-2 bg-white text-primary px-2 py-0.5 rounded-full text-xs">{pendingOrders.length}</span>}
        </button>
        <button 
          onClick={() => setActiveTab('menu')}
          className={`flex-1 md:flex-none px-8 py-3 rounded-xl font-extrabold transition-all ${activeTab === 'menu' ? 'bg-primary text-white shadow-lg shadow-primary/30' : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'}`}
        >
          Menu Manager
        </button>
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'orders' && (
          <motion.div key="orders" variants={containerVariants} initial="hidden" animate="show" exit={{ opacity: 0 }} className="space-y-6">
            <h2 className="text-2xl font-extrabold text-white flex items-center gap-2 mb-6">
              <span className="w-8 h-1 bg-primary rounded-full"></span> Incoming Orders
            </h2>
            
            {orders.length === 0 ? (
              <div className="bg-gray-800 rounded-2xl p-10 text-center border border-gray-700">
                <Package size={48} className="mx-auto text-gray-600 mb-4" />
                <h3 className="text-xl font-bold text-gray-300">No orders yet</h3>
                <p className="text-gray-500">When customers place orders, they will appear here in real-time.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {orders.map(order => (
                  <motion.div variants={itemVariants} key={order._id} className="bg-gray-800 border border-gray-700 rounded-2xl p-6 shadow-lg hover:shadow-xl transition-all">
                    <div className="flex justify-between items-start mb-4 border-b border-gray-700 pb-4">
                      <div>
                        <p className="text-xs text-primary font-bold tracking-widest uppercase mb-1">Order #{order._id.slice(-6)}</p>
                        <h3 className="text-lg font-bold text-white">{order.user?.name || 'Customer'}</h3>
                        <p className="text-sm text-gray-400">{new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                      </div>
                      <div className={`px-3 py-1 rounded-lg text-sm font-extrabold border ${
                        order.orderStatus === 'Pending' ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' :
                        order.orderStatus === 'Preparing' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
                        order.orderStatus === 'Out for Delivery' ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' :
                        'bg-green-500/10 text-green-400 border-green-500/20'
                      }`}>
                        {order.orderStatus}
                      </div>
                    </div>
                    
                    <div className="space-y-3 mb-6">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between items-center text-gray-300 text-sm">
                          <span className="font-semibold"><span className="text-gray-500 mr-2">{item.quantity}x</span> {item.name || item.menuItem?.name || 'Item'}</span>
                          <span>₹{(item.price || item.menuItem?.price) * item.quantity}</span>
                        </div>
                      ))}
                      <div className="border-t border-gray-700/50 pt-3 flex justify-between items-center text-white font-bold">
                        <span>Total Bill</span>
                        <span className="text-lg text-primary">₹{order.totalAmount}</span>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      {order.orderStatus === 'Pending' && (
                        <button onClick={() => updateOrderStatus(order._id, 'Preparing')} className="flex-1 bg-primary text-white py-2 rounded-xl font-bold hover:bg-primary-600 transition-colors">Accept & Prepare</button>
                      )}
                      {order.orderStatus === 'Preparing' && (
                        <button onClick={() => updateOrderStatus(order._id, 'Out for Delivery')} className="flex-1 bg-blue-500 text-white py-2 rounded-xl font-bold hover:bg-blue-600 transition-colors">Hand over to Delivery</button>
                      )}
                      {order.orderStatus === 'Out for Delivery' && (
                        <button disabled className="flex-1 bg-gray-700 text-gray-400 py-2 rounded-xl font-bold cursor-not-allowed flex items-center justify-center gap-2">
                          <Package size={16} /> Out for delivery
                        </button>
                      )}
                      {['Delivered', 'Cancelled'].includes(order.orderStatus) && (
                        <div className="flex-1 bg-gray-900/50 text-gray-500 py-2 rounded-xl font-bold text-center border border-gray-700">Order Completed</div>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {activeTab === 'menu' && (
          <motion.div key="menu" variants={containerVariants} initial="hidden" animate="show" exit={{ opacity: 0 }} className="space-y-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-extrabold text-white flex items-center gap-2">
                <span className="w-8 h-1 bg-primary rounded-full"></span> Menu Items
              </h2>
              <button onClick={() => setIsAddingItem(!isAddingItem)} className="bg-white text-primary px-4 py-2 rounded-xl font-extrabold hover:bg-gray-100 transition-colors flex items-center gap-2">
                {isAddingItem ? 'Cancel' : <><Plus size={18} /> Add Dish</>}
              </button>
            </div>

            {/* Add Item Form */}
            <AnimatePresence>
              {isAddingItem && (
                <motion.form 
                  initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleAddMenuItem}
                  className="bg-gray-800 p-6 rounded-2xl border border-gray-700 mb-8 overflow-hidden shadow-xl"
                >
                  <h3 className="text-lg font-bold text-white mb-4">Create New Menu Item</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <input required type="text" placeholder="Dish Name (e.g. Garlic Naan)" value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} className="bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-primary focus:outline-none" />
                    <input required type="number" placeholder="Price (₹)" value={newItem.price} onChange={e => setNewItem({...newItem, price: e.target.value})} className="bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-primary focus:outline-none" />
                    <input type="text" placeholder="Image URL (Unsplash etc.)" value={newItem.image} onChange={e => setNewItem({...newItem, image: e.target.value})} className="bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-primary focus:outline-none md:col-span-2" />
                    <textarea placeholder="Delicious description..." value={newItem.description} onChange={e => setNewItem({...newItem, description: e.target.value})} className="bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-primary focus:outline-none md:col-span-2 rows-2"></textarea>
                    
                    <label className="flex items-center gap-3 text-gray-300 font-bold cursor-pointer bg-gray-900 p-3 rounded-xl border border-gray-700">
                      <input type="checkbox" checked={newItem.isVeg} onChange={e => setNewItem({...newItem, isVeg: e.target.checked})} className="w-5 h-5 rounded text-primary focus:ring-primary bg-gray-800 border-gray-600" />
                      Pure Veg Item
                    </label>
                  </div>
                  <button type="submit" className="w-full bg-primary text-white font-extrabold py-3 rounded-xl hover:bg-primary-600 transition-colors shadow-lg">Save Dish to Menu</button>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Menu List */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {menu.map(item => (
                <motion.div variants={itemVariants} key={item._id} className="bg-gray-800 rounded-2xl border border-gray-700 overflow-hidden shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all group">
                  <div className="h-40 bg-gray-900 relative overflow-hidden">
                    <img src={item.image || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80"} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    <div className={`absolute top-3 left-3 w-5 h-5 rounded-md border-2 bg-white flex items-center justify-center ${item.isVeg ? 'border-green-500' : 'border-red-500'}`}>
                      <div className={`w-2.5 h-2.5 rounded-full ${item.isVeg ? 'bg-green-500' : 'bg-red-500'}`}></div>
                    </div>
                  </div>
                  <div className="p-5">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-bold text-lg text-white truncate pr-2">{item.name}</h3>
                      <span className="font-extrabold text-primary shrink-0">₹{item.price}</span>
                    </div>
                    <p className="text-sm text-gray-400 line-clamp-2 mb-4 h-10">{item.description}</p>
                    <div className="flex gap-2">
                      <button onClick={() => handleDeleteMenu(item._id)} className="flex-1 bg-gray-900/50 text-red-400 border border-red-900/30 py-2 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-red-900/20 transition-colors">
                        <Trash2 size={16} /> Delete
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
