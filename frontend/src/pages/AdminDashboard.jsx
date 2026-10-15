import { useState, useEffect } from 'react';
import { ShieldAlert, Check, X, Ban } from 'lucide-react';
import api from '../api/axios';
import { motion } from 'framer-motion';

export default function AdminDashboard() {
  const [fraudOrders, setFraudOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchFraudOrders = async () => {
    try {
      const res = await api.get('/admin/fraud/orders');
      setFraudOrders(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFraudOrders();
  }, []);

  const handleAction = async (id, action) => {
    try {
      await api.put(`/admin/fraud/orders/${id}/action`, { action });
      fetchFraudOrders();
    } catch (err) {
      alert("Failed to perform action");
    }
  };

  if (loading) return <div className="text-center py-20 text-gray-400">Loading dashboard...</div>;

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="flex items-center gap-3 mb-8 bg-gray-800 p-6 rounded-2xl border border-gray-700 shadow-lg">
        <div className="bg-red-500/20 text-red-400 p-3 rounded-full">
          <ShieldAlert size={32} />
        </div>
        <div>
          <h1 className="text-3xl font-extrabold text-white">Fraud Management Dashboard</h1>
          <p className="text-gray-400">Review flagged orders detected by the backend engine.</p>
        </div>
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gray-800 rounded-2xl shadow-xl border border-gray-700 overflow-hidden"
      >
        {fraudOrders.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-20 h-20 bg-gray-900 rounded-full flex items-center justify-center mx-auto mb-4 border border-gray-700">
              <ShieldAlert size={40} className="text-green-500" />
            </div>
            <h3 className="text-xl font-bold text-gray-200 mb-2">All Clear!</h3>
            <p className="text-gray-500">No pending fraud flags to review at this moment.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="bg-gray-900 border-b border-gray-700 text-gray-400 text-sm uppercase tracking-wider">
                  <th className="p-5 font-bold">User</th>
                  <th className="p-5 font-bold">Risk Score</th>
                  <th className="p-5 font-bold">Reasons</th>
                  <th className="p-5 font-bold">Date</th>
                  <th className="p-5 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {fraudOrders.map((flag) => (
                  <tr key={flag._id} className="border-b border-gray-700 hover:bg-gray-750 transition-colors">
                    <td className="p-5">
                      <p className="font-bold text-gray-200">{flag.user?.name}</p>
                      <p className="text-sm text-gray-500">{flag.user?.email}</p>
                    </td>
                    <td className="p-5">
                      <span className={`px-3 py-1.5 rounded-md font-extrabold text-sm border ${flag.riskScore >= 70 ? 'bg-red-900/30 text-red-400 border-red-800' : 'bg-orange-900/30 text-orange-400 border-orange-800'}`}>
                        {flag.riskScore}
                      </span>
                    </td>
                    <td className="p-5 text-sm text-gray-400">
                      <ul className="list-disc pl-4 space-y-1">
                        {flag.reasons.map((reason, i) => <li key={i}>{reason}</li>)}
                      </ul>
                    </td>
                    <td className="p-5 text-sm text-gray-500">
                      {new Date(flag.createdAt).toLocaleString()}
                    </td>
                    <td className="p-5">
                      <div className="flex gap-3">
                        <button 
                          onClick={() => handleAction(flag._id, 'approve')}
                          className="p-2.5 bg-green-900/30 text-green-400 border border-green-800 hover:bg-green-600 hover:text-white rounded-lg transition-colors" 
                          title="Approve Order (Mark as Safe)"
                        >
                          <Check size={18} />
                        </button>
                        <button 
                          onClick={() => handleAction(flag._id, 'reject')}
                          className="p-2.5 bg-red-900/30 text-red-400 border border-red-800 hover:bg-red-600 hover:text-white rounded-lg transition-colors"
                          title="Reject Order (Cancel Order)"
                        >
                          <X size={18} />
                        </button>
                        <button 
                          onClick={() => handleAction(flag._id, 'restrict_user')}
                          className="p-2.5 bg-gray-900 text-gray-400 border border-gray-700 hover:bg-gray-600 hover:text-white rounded-lg transition-colors"
                          title="Block User & Cancel Order"
                        >
                          <Ban size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}
