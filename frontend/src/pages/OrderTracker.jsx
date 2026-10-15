import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Truck, Home } from 'lucide-react';
import { io } from 'socket.io-client';
import useAuthStore from '../store/useAuthStore';
import api from '../api/axios';
import { motion } from 'framer-motion';

const STATUS_STAGES = ['Pending', 'Preparing', 'Out for Delivery', 'Delivered'];

export default function OrderTracker() {
  const { id } = useParams();
  const { user } = useAuthStore();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        const res = await api.get(`/orders/${id}`);
        setOrder(res.data.data);
      } catch (err) {
        setError('Failed to fetch order');
      } finally {
        setLoading(false);
      }
    };
    fetchOrder();

    const socket = io('http://localhost:5000');
    if (user) {
      socket.emit('join', user.id);
    }

    socket.on('orderStatusUpdate', (data) => {
      if (data.orderId === id) {
        setOrder((prev) => ({
          ...prev,
          orderStatus: data.status,
          statusHistory: [...(prev?.statusHistory || []), { status: data.status, timestamp: data.timestamp }]
        }));
      }
    });

    return () => socket.disconnect();
  }, [id, user]);

  if (loading) return <div className="text-center py-20 text-gray-400">Loading order tracker...</div>;
  if (error || !order) return <div className="text-center py-20 text-red-400 font-bold text-xl">{error || 'Order not found'}</div>;

  const currentStageIndex = STATUS_STAGES.indexOf(order.orderStatus) !== -1 ? STATUS_STAGES.indexOf(order.orderStatus) : 0;
  const isCancelled = order.orderStatus === 'Cancelled';

  return (
    <div className="container mx-auto px-4 py-8 max-w-3xl">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-gray-800 rounded-3xl shadow-2xl border border-gray-700 p-8"
      >
        <div className="flex justify-between items-start mb-6">
          <div>
            <h2 className="text-3xl font-extrabold text-white mb-2">Order #{order._id.slice(-6).toUpperCase()}</h2>
            <p className="text-gray-400">Placed on {new Date(order.createdAt).toLocaleString()}</p>
          </div>
          {order.fraudFlagged && (
            <div className="bg-red-900/50 border border-red-800 text-red-400 px-4 py-2 text-sm font-bold rounded-lg animate-pulse">
              Under Review
            </div>
          )}
        </div>
        
        {isCancelled ? (
          <div className="bg-red-900/30 border border-red-800 rounded-xl p-8 text-center my-8">
            <div className="text-red-500 font-bold text-2xl mb-2">Order Cancelled</div>
            <p className="text-red-400">
              {order.cancelledBy === 'admin' 
                ? "This order was cancelled by the administration due to security flags."
                : order.cancelledBy === 'restaurant'
                  ? "This order was cancelled by the restaurant."
                  : "This order was cancelled by you."}
            </p>
          </div>
        ) : (
          <div className="relative mt-16 mb-12 bg-gray-900 p-8 rounded-2xl border border-gray-700">
            <div className="overflow-hidden h-2 mb-4 text-xs flex rounded-full bg-gray-800 relative z-0">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${(currentStageIndex / (STATUS_STAGES.length - 1)) * 100}%` }}
                transition={{ duration: 1, ease: "easeInOut" }}
                className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-primary"
              ></motion.div>
            </div>
            <div className="flex justify-between w-full relative -top-7 z-10">
              {STATUS_STAGES.map((stage, idx) => (
                <div key={stage} className={`flex flex-col items-center ${idx <= currentStageIndex ? 'text-primary' : 'text-gray-500'}`}>
                  <motion.div 
                    initial={{ scale: 0.8 }}
                    animate={{ scale: idx === currentStageIndex ? 1.2 : 1 }}
                    className={`w-12 h-12 rounded-full flex items-center justify-center border-4 border-gray-900 shadow-xl ${idx <= currentStageIndex ? 'bg-primary text-white' : 'bg-gray-800 text-gray-500'}`}
                  >
                    {idx === 0 && <Clock size={20} />}
                    {idx === 1 && <CheckCircle2 size={20} />}
                    {idx === 2 && <Truck size={20} />}
                    {idx === 3 && <Home size={20} />}
                  </motion.div>
                  <span className={`text-sm font-bold mt-3 ${idx === currentStageIndex ? 'text-white' : ''}`}>{stage}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="border-t border-gray-700 pt-8 mt-4">
          <h3 className="font-extrabold text-xl text-white mb-6">Status History</h3>
          <ul className="space-y-6">
            {order.statusHistory?.slice().reverse().map((history, idx) => (
              <motion.li 
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.1 }}
                key={idx} 
                className="flex gap-4 items-start"
              >
                <div className="relative">
                  <div className={`w-3 h-3 rounded-full mt-1.5 ${idx === 0 ? 'bg-primary shadow-[0_0_10px_rgba(252,128,25,0.8)]' : 'bg-gray-600'}`}></div>
                  {idx !== order.statusHistory.length - 1 && <div className="absolute top-4 left-1.5 w-0.5 h-12 bg-gray-700 -ml-[1px]"></div>}
                </div>
                <div>
                  <p className={`font-bold ${idx === 0 ? 'text-white text-lg' : 'text-gray-300'}`}>{history.status}</p>
                  <p className="text-sm text-gray-500">{new Date(history.timestamp).toLocaleString()}</p>
                </div>
              </motion.li>
            ))}
          </ul>
          {!isCancelled && order.orderStatus === 'Pending' && (
            <div className="mt-8 pt-8 border-t border-gray-700 flex justify-center">
              <button 
                onClick={async () => {
                  if(window.confirm('Are you sure you want to cancel this order?')) {
                    try {
                      await api.post(`/orders/cancel/${id}`);
                      window.location.reload();
                    } catch (err) {
                      alert('Failed to cancel order: ' + (err.response?.data?.message || err.message));
                    }
                  }
                }}
                className="text-red-400 hover:text-red-300 font-medium underline transition-colors"
              >
                Cancel Order
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
