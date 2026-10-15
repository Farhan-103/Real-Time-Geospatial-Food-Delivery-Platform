const mongoose=require('mongoose'); 
require('dotenv').config(); 
const Restaurant=require('../src/models/restaurant'); 
async function run(){ 
  await mongoose.connect(process.env.MONGO_URL); 
  const r = await Restaurant.aggregate([{ $match: { isApproved: true } }, { $lookup: { from: 'menus', localField: '_id', foreignField: 'restaurant', as: 'menuItems' } }, { $limit: 1 }]); 
  console.log(JSON.stringify(r, null, 2)); 
  process.exit(0); 
} 
run();
