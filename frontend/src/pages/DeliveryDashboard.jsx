import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bike, MapPin, CheckCircle, Package, Clock, XCircle, RefreshCw, Store } from 'lucide-react';
import api from '../api/axios';

export default function DeliveryDashboard() {
  const [partner, setPartner] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/orders/delivery');
      setOrders(res.data.data);
      setPartner(res.data.partner);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 10000); // Auto-refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const toggleAvailability = async () => {
    if (!partner) return;
    try {
      const res = await api.put('/delivery/set-status', { isAvailable: !partner.isAvailable });
      setPartner(res.data.data);
    } catch (err) {
      alert("Failed to update status");
    }
  };

  const updateOrderStatus = async (orderId, newStatus) => {
    try {
      await api.put(`/orders/update-status/${orderId}`, { status: newStatus });
      setOrders(prev => prev.map(o => o._id === orderId ? { ...o, orderStatus: newStatus } : o));
    } catch (err) {
      alert("Failed to update order status");
    }
  };

  const declineDelivery = async (orderId) => {
    try {
      await api.post(`/orders/${orderId}/decline-delivery`);
      setOrders(prev => prev.filter(o => o._id !== orderId));
    } catch (err) {
      alert("Failed to decline order");
    }
  };

  if (loading && !partner) {
    return (
      <div className="container mx-auto px-4 py-8 flex justify-center items-center h-96">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const activeOrders = orders.filter(o => ['Preparing', 'Out for Delivery'].includes(o.orderStatus));
  const completedOrders = orders.filter(o => o.orderStatus === 'Delivered');

  return (
    <div className="container mx-auto px-4 py-8 max-w-5xl">
      {/* Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}
        className="bg-gray-800 rounded-3xl p-8 mb-8 border border-gray-700 shadow-xl flex flex-col md:flex-row justify-between items-center gap-6"
      >
        <div className="flex items-center gap-6">
          <div className="w-24 h-24 bg-gray-900 rounded-full border-4 border-gray-700 flex items-center justify-center shadow-inner relative">
            <Bike size={40} className={partner?.isAvailable ? "text-primary" : "text-gray-500"} />
            <div className={`absolute bottom-0 right-0 w-6 h-6 rounded-full border-4 border-gray-800 ${partner?.isAvailable ? 'bg-green-500' : 'bg-red-500'}`}></div>
          </div>
          <div>
            <h1 className="text-3xl font-extrabold text-white mb-1">{partner?.name || 'Delivery Partner'}</h1>
            <p className="text-gray-400 font-medium">Unified Delivery Fleet</p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3">
          <div className="bg-gray-900 px-6 py-3 rounded-2xl border border-gray-700 text-center">
            <p className="text-xs text-gray-500 font-bold uppercase tracking-widest mb-1">Active Deliveries</p>
            <p className="text-2xl font-black text-white">{activeOrders.length} <span className="text-sm text-gray-500 font-normal">/ {partner?.maxConcurrentOrders}</span></p>
          </div>
          <button 
            onClick={toggleAvailability}
            className={`w-full py-2 px-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${partner?.isAvailable ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20' : 'bg-green-500/10 text-green-500 hover:bg-green-500/20'}`}
          >
            <RefreshCw size={16} /> {partner?.isAvailable ? 'Go Offline' : 'Go Online'}
          </button>
        </div>
      </motion.div>

      {/* Orders Grid */}
      <div className="space-y-6">
        <h2 className="text-2xl font-extrabold text-white flex items-center gap-2">
          <span className="w-8 h-1 bg-primary rounded-full"></span> Active Assignments
        </h2>

        {activeOrders.length === 0 ? (
          <div className="bg-gray-800 rounded-2xl p-10 text-center border border-gray-700">
            <Package size={48} className="mx-auto text-gray-600 mb-4" />
            <h3 className="text-xl font-bold text-gray-300">No active deliveries</h3>
            <p className="text-gray-500">Stay online. New orders will appear here automatically.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {activeOrders.map(order => (
              <motion.div key={order._id} className="bg-gray-800 border border-gray-700 rounded-2xl overflow-hidden shadow-lg flex flex-col">
                <div className="p-5 border-b border-gray-700 bg-gray-900/30">
                  <div className="flex justify-between items-start mb-2">
                    <p className="text-xs text-primary font-bold tracking-widest uppercase">Order #{order._id.slice(-6)}</p>
                    <span className={`px-2 py-1 rounded text-xs font-extrabold ${order.orderStatus === 'Preparing' ? 'bg-blue-500/20 text-blue-400' : 'bg-purple-500/20 text-purple-400'}`}>
                      {order.orderStatus}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">₹{order.totalAmount} • {order.items.length} items</h3>
                </div>

                <div className="p-5 space-y-4 flex-grow">
                  <div className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center text-white"><Store size={14} /></div>
                      <div className="w-0.5 h-10 bg-gray-700 my-1"></div>
                      <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary"><MapPin size={14} /></div>
                    </div>
                    <div className="flex flex-col justify-between py-1">
                      <div>
                        <p className="text-xs text-gray-500 font-bold uppercase">Pickup From</p>
                        <p className="font-bold text-white">{order.restaurant?.name}</p>
                        <p className="text-sm text-gray-400">{order.restaurant?.address}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 font-bold uppercase mt-2">Deliver To</p>
                        <p className="font-bold text-white">{order.user?.name}</p>
                        <p className="text-sm text-gray-400">{order.deliveryAddress}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-5 pt-0 mt-auto flex gap-3">
                  {order.orderStatus === 'Preparing' && (
                    <>
                      <button onClick={() => declineDelivery(order._id)} className="flex-1 py-3 rounded-xl font-bold bg-gray-700 text-gray-300 hover:bg-gray-600 transition-colors">Decline</button>
                      <button onClick={() => updateOrderStatus(order._id, 'Out for Delivery')} className="flex-1 py-3 rounded-xl font-bold bg-primary text-white hover:bg-primary-600 transition-colors">Start Delivery</button>
                    </>
                  )}
                  {order.orderStatus === 'Out for Delivery' && (
                    <button onClick={() => updateOrderStatus(order._id, 'Delivered')} className="w-full py-3 rounded-xl font-bold bg-green-500 text-white hover:bg-green-600 transition-colors flex items-center justify-center gap-2">
                      <CheckCircle size={20} /> Mark as Delivered
                    </button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
