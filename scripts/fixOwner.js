const mongoose = require('mongoose');
require('dotenv').config();
const User = require('../src/models/User');
const Restaurant = require('../src/models/restaurant');

async function fixOwner() {
  await mongoose.connect(process.env.MONGO_URL);
  
  // Create or find explicit owner account
  let owner = await User.findOne({ email: 'owner@test.com' });
  if (!owner) {
    owner = await User.create({ 
      name: 'Dummy Owner', 
      email: 'owner@test.com', 
      password: 'password123', 
      role: 'restaurant' 
    });
    console.log("Created owner@test.com");
  } else {
    owner.password = 'password123'; // ensure password is set
    await owner.save();
    console.log("Updated owner@test.com password");
  }

  // Update all restaurants to belong to this owner
  await Restaurant.updateMany({}, { owner: owner._id });
  console.log("Assigned all restaurants to owner@test.com");
  
  process.exit(0);
}

fixOwner();
