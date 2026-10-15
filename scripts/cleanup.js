const mongoose = require('mongoose');
require('dotenv').config();
const Restaurant = require('../src/models/restaurant');
const User = require('../src/models/User');
const Order = require('../src/models/order');
const Menu = require('../src/models/Menu');

async function cleanup() {
  await mongoose.connect(process.env.MONGO_URL);
  console.log('Connected to DB. Cleaning up E2E test data...');
  
  const resResult = await Restaurant.deleteMany({ name: 'Spicy Treats' });
  console.log('Deleted restaurants:', resResult.deletedCount);
  
  const userResult = await User.deleteMany({ email: /testuser_/ });
  console.log('Deleted test users:', userResult.deletedCount);
  
  const orderResult = await Order.deleteMany({ deliveryAddress: 'India Gate' });
  console.log('Deleted test orders:', orderResult.deletedCount);
  
  const menuResult = await Menu.deleteMany({ name: 'Butter Chicken', price: 300 });
  console.log('Deleted test menu items:', menuResult.deletedCount);
  
  console.log('Cleanup complete!');
  process.exit(0);
}
cleanup();
