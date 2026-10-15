const mongoose = require('mongoose');
require('dotenv').config();
const Menu = require('../src/models/Menu');

async function fixImages() {
  await mongoose.connect(process.env.MONGO_URL);
  
  await Menu.updateOne({ name: "Veggie Burger" }, { image: "https://images.unsplash.com/photo-1520072959219-c595dc870360?w=500&q=80" }); 

  console.log("Images fixed!");
  process.exit(0);
}
fixImages();
