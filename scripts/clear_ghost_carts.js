const mongoose = require('mongoose');
require('dotenv').config();
const Cart = require('../src/models/Cart');

async function run() {
  await mongoose.connect(process.env.MONGO_URL);
  const result = await Cart.deleteMany({ items: { $size: 0 } });
  console.log('Deleted empty carts:', result.deletedCount);
  
  const allCarts = await Cart.deleteMany({});
  console.log('Deleted all carts:', allCarts.deletedCount);
  
  process.exit(0);
}
run();
