const mongoose = require('mongoose');
require('dotenv').config();
const Order = require('../src/models/order');
const DeliveryPartner = require('../src/models/DeliveryPartner');

async function assignAll() {
  await mongoose.connect(process.env.MONGO_URL);
  
  const driver = await DeliveryPartner.findOne();
  
  if (!driver) {
    console.log("No driver found!");
    process.exit(1);
  }
  
  const result = await Order.updateMany(
    { orderStatus: { $in: ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery'] } },
    { deliveryPartner: driver._id }
  );
  
  console.log(`Assigned ${result.modifiedCount} orders to the unified driver!`);
  process.exit(0);
}

assignAll();
