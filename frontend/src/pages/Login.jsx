import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import useAuthStore from '../store/useAuthStore';
import { motion } from 'framer-motion';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { login, isLoading, error } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    const success = await login(email, password);
    if (success) {
      navigate('/');
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-4rem)] bg-gray-900 px-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md p-8 bg-gray-800 rounded-2xl shadow-2xl border border-gray-700"
      >
        <div className="text-center mb-8">
          <h2 className="text-3xl font-extrabold text-white mb-2">Welcome Back</h2>
          <p className="text-gray-400">Sign in to continue your food journey.</p>
        </div>
        
        {error && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="p-3 mb-6 text-sm text-red-200 bg-red-900/50 border border-red-800 rounded-lg">
            {error}
          </motion.div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Email</label>
            <input 
              type="email" 
              required
              className="w-full p-3 bg-gray-900 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Password</label>
            <input 
              type="password" 
              required
              className="w-full p-3 bg-gray-900 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="submit" 
            disabled={isLoading}
            className="w-full py-3 bg-primary text-white font-bold rounded-lg shadow-lg hover:bg-orange-500 transition-colors disabled:opacity-50 mt-4"
          >
            {isLoading ? 'Logging in...' : 'Sign In'}
          </motion.button>
        </form>
        
        <p className="mt-6 text-center text-sm text-gray-400">
          Don't have an account? <Link to="/register" className="text-primary font-semibold hover:underline">Sign up</Link>
        </p>
        
        {/* Demo Credentials Box */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-8 bg-gray-800/50 border border-gray-700 rounded-xl p-4 text-sm text-gray-400 max-w-md mx-auto"
        >
          <h4 className="text-primary font-bold mb-2 flex items-center justify-center gap-2">
            🍕 Demo Owner Accounts
          </h4>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div><span className="text-white font-bold">Burger King:</span> <br/>owner1@test.com</div>
            <div><span className="text-white font-bold">Sushi Master:</span> <br/>owner2@test.com</div>
            <div><span className="text-white font-bold">Pizza Heaven:</span> <br/>owner3@test.com</div>
            <div><span className="text-white font-bold">Green Bowl:</span> <br/>owner4@test.com</div>
          </div>
          <div className="mt-2 text-center text-xs">
            <span className="text-blue-400 font-bold">Delivery Partner:</span> driver@test.com
          </div>
          <div className="text-center mt-3 pt-2 border-t border-gray-700/50">
            Password for all: <span className="text-white font-bold bg-gray-900 px-2 py-1 rounded">password123</span>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
