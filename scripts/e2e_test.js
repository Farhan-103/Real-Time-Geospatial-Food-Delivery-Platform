require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const connectDB = require("../src/config/db");

// Models
const User = require("../src/models/User");
const Restaurant = require("../src/models/restaurant");
const DeliveryPartner = require("../src/models/DeliveryPartner");
const Menu = require("../src/models/Menu");
const Cart = require("../src/models/Cart");
const Order = require("../src/models/order");
const SurgeConfig = require("../src/models/SurgeConfig");
const FraudFlag = require("../src/models/FraudFlag");

// Controllers to simulate calls or we can use axios. Since we want to test exactly what's happening, 
// running against the database directly using controllers or just creating models directly is faster,
// but the prompt says "test everything" so let's just run an axios flow.
// Actually, axios flow is better to test the express endpoints directly.
const axios = require('axios');
const API_URL = 'http://localhost:5000/api';

async function runTests() {
  console.log("Starting e2e tests...");
  const uniqueId = Date.now();
  
  // 1. Direct DB Setup for Delivery Partner
  await connectDB();
  const deliveryEmail = `delivery_${uniqueId}@test.com`;
  const hashed = await bcrypt.hash("password", 10);
  const deliveryUser = await User.create({
    name: "Delivery Guy", email: deliveryEmail, password: hashed, role: "delivery"
  });
  await DeliveryPartner.create({
    user: deliveryUser._id,
    name: "Delivery Guy",
    phone: "9999999999",
    currentLocation: { type: "Point", coordinates: [77.2090, 28.6139] },
    isAvailable: true
  });
  console.log("Delivery Partner seeded.");

  // 2. Register regular user
  const userRes = await axios.post(`${API_URL}/auth/register`, {
    name: "Test User", email: `user_${uniqueId}@test.com`, password: "password", role: "user"
  });
  console.log("User registered:", userRes.data.success);
  
  const userLogin = await axios.post(`${API_URL}/auth/login`, {
    email: `user_${uniqueId}@test.com`, password: "password"
  });
  const userToken = userLogin.data.token;
  const jwt = require("jsonwebtoken");
  const userId = jwt.decode(userToken).id;

  // 3. Register restaurant owner
  const ownerRes = await axios.post(`${API_URL}/auth/register`, {
    name: "Owner", email: `owner_${uniqueId}@test.com`, password: "password", role: "restaurant"
  });
  const ownerLogin = await axios.post(`${API_URL}/auth/login`, {
    email: `owner_${uniqueId}@test.com`, password: "password"
  });
  const ownerToken = ownerLogin.data.token;

  // 4. Admin Login
  const adminLogin = await axios.post(`${API_URL}/auth/login`, {
    email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD
  });
  const adminToken = adminLogin.data.token;

  // 5. Create & Approve Restaurant
  const resCreate = await axios.post(`${API_URL}/restaurants`, {
    name: "Spicy Treats", city: "Delhi", address: "Connaught Place",
    cuisine: ["Indian", "Chinese"], location: { type: "Point", coordinates: [77.2090, 28.6139] }
  }, { headers: { Authorization: `Bearer ${ownerToken}` } });
  
  const restaurantId = resCreate.data.data._id;
  await axios.put(`${API_URL}/admin/restaurant/${restaurantId}/approve`, {}, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  console.log("Restaurant created and approved.");

  // 6. Create Menu Item
  const menuRes = await axios.post(`${API_URL}/menu`, {
    name: "Butter Chicken", price: 300, isVeg: false
  }, { headers: { Authorization: `Bearer ${ownerToken}` } });
  const menuItemId = menuRes.data.data._id;
  console.log("Menu item created.");

  // 7. Add to Cart
  await axios.post(`${API_URL}/cart`, {
    menuItemId, quantity: 2, restaurantId
  }, { headers: { Authorization: `Bearer ${userToken}` } });
  console.log("Added to cart.");

  // 8. Calculate Delivery Fee
  const feeRes = await axios.post(`${API_URL}/orders/calculate-delivery-fee`, {
    restaurantId
  }, { headers: { Authorization: `Bearer ${userToken}` } });
  console.log("Delivery Fee:", feeRes.data.data);

  // 9. Place Order 1
  const orderRes = await axios.post(`${API_URL}/orders/create`, {
    deliveryAddress: "India Gate"
  }, { headers: { Authorization: `Bearer ${userToken}` } });
  const order1Id = orderRes.data.data._id;
  console.log("Order 1 placed. Delivery Partner:", orderRes.data.data.deliveryPartner);

  // 10. Fraud Check - Rapidly place 2 more orders
  await axios.post(`${API_URL}/cart`, { menuItemId, quantity: 1, restaurantId }, { headers: { Authorization: `Bearer ${userToken}` } });
  await axios.post(`${API_URL}/orders/create`, { deliveryAddress: "India Gate" }, { headers: { Authorization: `Bearer ${userToken}` } });
  await axios.post(`${API_URL}/cart`, { menuItemId, quantity: 1, restaurantId }, { headers: { Authorization: `Bearer ${userToken}` } });
  await axios.post(`${API_URL}/orders/create`, { deliveryAddress: "India Gate" }, { headers: { Authorization: `Bearer ${userToken}` } });
  await axios.post(`${API_URL}/cart`, { menuItemId, quantity: 1, restaurantId }, { headers: { Authorization: `Bearer ${userToken}` } });
  const fraudOrderRes = await axios.post(`${API_URL}/orders/create`, { deliveryAddress: "India Gate" }, { headers: { Authorization: `Bearer ${userToken}` } });
  
  console.log("Order 4 placed. Fraud Flagged:", fraudOrderRes.data.data.fraudFlagged);
  
  // 11. Fetch Fraud Orders as Admin
  const fraudList = await axios.get(`${API_URL}/admin/fraud/orders`, { headers: { Authorization: `Bearer ${adminToken}` } });
  console.log("Fraud Orders Count:", fraudList.data.count);

  // 12. Delivery Partner declines
  const dpLogin = await axios.post(`${API_URL}/auth/login`, {
    email: deliveryEmail, password: "password"
  });
  const dpToken = dpLogin.data.token;
  
  await axios.post(`${API_URL}/orders/${order1Id}/decline-delivery`, {}, {
    headers: { Authorization: `Bearer ${dpToken}` }
  });
  console.log("Delivery partner declined order.");

  // 13. Search
  const searchRes = await axios.get(`${API_URL}/restaurants/search?cuisine=Indian&q=Butter`);
  console.log("Search results count:", searchRes.data.count);

  // 14. Recommendations
  const recRes = await axios.get(`${API_URL}/restaurants/recommendations/${userId}`, {
    headers: { Authorization: `Bearer ${userToken}` }
  });
  console.log("Recommendations strategy:", recRes.data.strategy);

  console.log("All E2E tests completed successfully.");
  process.exit(0);
}

runTests().catch(err => {
  console.error("Test failed:", err.response ? err.response.data : err.message);
  if (err.response) console.error("Status:", err.response.status, "URL:", err.config.url);
  process.exit(1);
});
