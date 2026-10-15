const DeliveryPartner = require("../models/DeliveryPartner");
const Order = require("../models/order");
const { assignDeliveryPartner } = require("../utils/assignDelivery");

exports.setStatus = async (req, res) => {
  try {
    const partner = await DeliveryPartner.findOne({ user: req.user._id });
    if (!partner) {
      return res.status(404).json({ success: false, message: "Delivery partner profile not found" });
    }

    const { isAvailable, longitude, latitude } = req.body;
    if (isAvailable !== undefined) {
      partner.isAvailable = isAvailable;
    }
    if (longitude !== undefined && latitude !== undefined) {
      partner.currentLocation.coordinates = [longitude, latitude];
    }
    await partner.save();

    res.status(200).json({ success: true, data: partner });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.declineDelivery = async (req, res) => {
  try {
    const orderId = req.params.id || req.params.orderId;
    let order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found", requestedOrderId: orderId, allParams: req.params });
    }

    if (order.deliveryPartner) {
      if (!order.declinedBy.includes(order.deliveryPartner)) {
        order.declinedBy.push(order.deliveryPartner);
      }
      
      const partner = await DeliveryPartner.findById(order.deliveryPartner);
      if (partner) {
        partner.currentOrderCount = Math.max(0, partner.currentOrderCount - 1);
        partner.isAvailable = true;
        await partner.save();
      }
      
      order.deliveryPartner = null;
      await order.save();

      order = await assignDeliveryPartner(order);
    }

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
