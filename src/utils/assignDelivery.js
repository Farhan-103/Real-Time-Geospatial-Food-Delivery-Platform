const DeliveryPartner = require("../models/DeliveryPartner");
const restaurant = require("../models/restaurant");

exports.assignDeliveryPartner = async (order) => {
  try {
    let orderRestaurant = order.restaurant;
    if (!orderRestaurant || !orderRestaurant.location) {
      orderRestaurant = await restaurant.findById(order.restaurant);
    }
    
    if (!orderRestaurant || !orderRestaurant.location || !orderRestaurant.location.coordinates) {
      return order; // Can't assign without location
    }

    const partner = await DeliveryPartner.findOne({
      isAvailable: true,
      $expr: { $lt: ["$currentOrderCount", "$maxConcurrentOrders"] },
      _id: { $nin: order.declinedBy || [] }
    });

    if (partner) {
      order.deliveryPartner = partner._id;
      await order.save();
      
      const newCount = partner.currentOrderCount + 1;
      const isAvailable = newCount < partner.maxConcurrentOrders;
      await DeliveryPartner.findByIdAndUpdate(partner._id, {
        $inc: { currentOrderCount: 1 },
        isAvailable
      });
    } else {
      order.deliveryPartner = null;
      await order.save();
    }
    
    return order;
  } catch (error) {
    console.error("Error assigning delivery partner:", error);
    return order;
  }
};
