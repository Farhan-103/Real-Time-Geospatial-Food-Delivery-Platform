import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Search, User, LogOut, Home, Store, Package } from 'lucide-react';
import useAuthStore from '../store/useAuthStore';
import { motion } from 'framer-motion';

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <motion.nav 
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      className="bg-gray-800/80 backdrop-blur-md shadow-lg border-b border-gray-700 fixed w-full top-0 z-50 h-16 flex items-center"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 w-full max-w-7xl flex justify-between items-center">
        <Link to="/" className="flex items-center gap-2 text-primary font-bold text-2xl tracking-tight hover:scale-105 transition-transform">
          <ShoppingBag size={28} />
          Swig
        </Link>

        <div className="flex items-center gap-6">
          {user && (
            <>
              {user.role === 'user' && (
                <>
                  <Link to="/" className="flex items-center gap-1 text-gray-300 hover:text-primary transition-colors font-medium">
                    <Home size={18} />
                    <span className="hidden sm:inline">Home</span>
                  </Link>

                  <Link to="/search" className="flex items-center gap-1 text-gray-300 hover:text-primary transition-colors font-medium">
                    <Search size={18} />
                    <span className="hidden sm:inline">Search</span>
                  </Link>

                  <Link to="/cart" className="flex items-center gap-1 text-gray-300 hover:text-primary transition-colors font-medium">
                    <ShoppingBag size={18} />
                    <span className="hidden sm:inline">Cart</span>
                  </Link>
                  
                  <Link to="/orders" className="flex items-center gap-1 text-gray-300 hover:text-primary transition-colors font-medium">
                    <Package size={18} />
                    <span className="hidden sm:inline">Orders</span>
                  </Link>
                </>
              )}
              
              <div className="flex items-center gap-4 border-l border-gray-600 pl-4 ml-2">
                {user.role === 'admin' && (
                  <Link to="/admin" className="flex items-center gap-1 text-gray-300 hover:text-primary transition-colors font-medium">
                    <User size={18} />
                    <span className="hidden sm:inline">Admin</span>
                  </Link>
                )}
                {user.role === 'delivery' && (
                  <Link to="/delivery" className="flex items-center gap-1 text-gray-300 hover:text-primary transition-colors font-medium">
                    <User size={18} />
                    <span className="hidden sm:inline">Partner</span>
                  </Link>
                )}
                {user.role === 'restaurant' && (
                  <Link to="/owner" className="flex items-center gap-1 text-gray-300 hover:text-primary transition-colors font-medium">
                    <Store size={18} />
                    <span className="hidden sm:inline">Owner</span>
                  </Link>
                )}
                <span className="flex items-center gap-1 text-gray-300 font-medium">
                  <User size={18} />
                  <span className="hidden sm:inline text-gray-400">Hi, {user.name || user.role}</span>
                </span>
                <button 
                  onClick={handleLogout}
                  className="flex items-center gap-1 text-gray-300 hover:text-red-400 transition-colors font-medium"
                >
                  <LogOut size={18} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </motion.nav>
  );
}
