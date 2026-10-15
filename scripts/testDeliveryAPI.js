const axios = require('axios');
require('dotenv').config();

async function testEndpoint() {
  try {
    // 1. Login
    const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
      email: 'driver@test.com',
      password: 'password123'
    });
    
    const token = loginRes.data.token;
    console.log("Logged in, token:", token.substring(0, 20) + "...");
    
    // 2. Fetch delivery orders
    const ordersRes = await axios.get('http://localhost:5000/api/orders/delivery', {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    console.log("Response status:", ordersRes.status);
    console.log("Partner data:", ordersRes.data.partner);
    console.log("Orders count:", ordersRes.data.data.length);
    
  } catch (err) {
    console.error("Error:", err.response ? err.response.data : err.message);
  }
}

testEndpoint();
