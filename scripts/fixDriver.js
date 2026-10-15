const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
require('dotenv').config();
const User = require('../src/models/User');
const DeliveryPartner = require('../src/models/DeliveryPartner');

async function fixDriver() {
  await mongoose.connect(process.env.MONGO_URL);
  
  await DeliveryPartner.deleteMany({});
  await User.deleteMany({ role: 'delivery' });
  
  const hashedPassword = await bcrypt.hash('password123', 10);
  
  const driverUser = await User.create({
    name: 'Unified Driver',
    email: 'driver@test.com',
    password: hashedPassword,
    role: 'delivery'
  });
  
  await DeliveryPartner.create({
    user: driverUser._id,
    name: 'Unified Driver',
    phone: '8888888888',
    isAvailable: true,
    currentOrderCount: 0,
    maxConcurrentOrders: 9999, // Uncapped for testing
    currentLocation: {
      type: 'Point',
      coordinates: [77.2090, 28.6139] // Delhi
    }
  });
  
  console.log("Created unified driver: driver@test.com");
  process.exit(0);
}

fixDriver();
