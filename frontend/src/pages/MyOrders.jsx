import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Package, Clock, MapPin, ExternalLink } from 'lucide-react';
import api from '../api/axios';
import { motion } from 'framer-motion';

export default function MyOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const res = await api.get('/orders/my');
        setOrders(res.data.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8 flex justify-center items-center h-96">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <h1 className="text-3xl font-extrabold text-white mb-8 flex items-center gap-3">
        <Package className="text-primary" size={32} />
        My Orders
      </h1>

      {orders.length === 0 ? (
        <div className="bg-gray-800 rounded-3xl p-16 text-center border border-gray-700">
          <Package size={64} className="mx-auto text-gray-600 mb-6" />
          <h2 className="text-2xl font-bold text-gray-200 mb-2">No orders found</h2>
          <p className="text-gray-500 mb-6">Looks like you haven't placed any orders yet.</p>
          <Link to="/" className="bg-primary text-white font-bold py-3 px-8 rounded-xl hover:bg-primary-600 transition-colors">
            Browse Restaurants
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map(order => (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              key={order._id} 
              className="bg-gray-800 rounded-2xl border border-gray-700 overflow-hidden shadow-lg hover:border-gray-600 transition-colors"
            >
              <div className="p-6">
                <div className="flex justify-between items-start border-b border-gray-700 pb-4 mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-xl font-bold text-white">{order.restaurant?.name || 'Restaurant'}</h3>
                      <span className={`px-2 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider ${
                        order.orderStatus === 'Pending' ? 'bg-yellow-500/10 text-yellow-500' :
                        order.orderStatus === 'Preparing' ? 'bg-blue-500/10 text-blue-400' :
                        order.orderStatus === 'Out for Delivery' ? 'bg-purple-500/10 text-purple-400' :
                        order.orderStatus === 'Delivered' ? 'bg-green-500/10 text-green-400' :
                        'bg-red-500/10 text-red-400'
                      }`}>
                        {order.orderStatus}
                      </span>
                    </div>
                    <p className="text-gray-400 text-sm flex items-center gap-1">
                      <MapPin size={14} /> {order.restaurant?.address || 'Address'}
                    </p>
                    <p className="text-gray-500 text-xs mt-1">
                      {new Date(order.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-400 font-medium">Order #{order._id.slice(-6)}</p>
                    <p className="text-xl font-extrabold text-primary mt-1">₹{order.totalAmount}</p>
                  </div>
                </div>

                <div className="space-y-2 mb-6">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center text-sm text-gray-300">
                      <span><span className="text-gray-500 mr-2">{item.quantity}x</span> {item.name || item.menuItem?.name || 'Item'}</span>
                    </div>
                  ))}
                </div>

                <div className="flex gap-4">
                  <Link 
                    to={`/order/${order._id}`} 
                    className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    {['Pending', 'Preparing', 'Out for Delivery'].includes(order.orderStatus) ? (
                      <>Track Live Order <ExternalLink size={18} /></>
                    ) : (
                      <>View Details <ExternalLink size={18} /></>
                    )}
                  </Link>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
