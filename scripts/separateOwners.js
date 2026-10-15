const mongoose = require('mongoose');
require('dotenv').config();
const User = require('../src/models/User');
const Restaurant = require('../src/models/restaurant');

async function separateOwners() {
  await mongoose.connect(process.env.MONGO_URL);
  
  const restaurants = await Restaurant.find();
  
  for (let i = 0; i < restaurants.length; i++) {
    const r = restaurants[i];
    const ownerEmail = `owner${i+1}@test.com`;
    
    let owner = await User.findOne({ email: ownerEmail });
    if (!owner) {
      owner = await User.create({ 
        name: `${r.name} Owner`, 
        email: ownerEmail, 
        password: 'password123', 
        role: 'restaurant' 
      });
    } else {
      owner.password = 'password123';
      await owner.save();
    }
    
    r.owner = owner._id;
    await r.save();
    console.log(`Assigned ${r.name} to ${ownerEmail}`);
  }
  
  process.exit(0);
}

separateOwners();
