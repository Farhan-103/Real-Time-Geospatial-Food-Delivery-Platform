// Mount the browser app once and load the shared responsive styles.
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.jsx';
import './styles/base.css';
import './styles/customer.css';
import './styles/operations.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
