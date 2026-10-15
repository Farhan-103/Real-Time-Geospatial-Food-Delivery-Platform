const Order = require("../models/order");
const Cart = require("../models/Cart");
const restaurant = require("../models/restaurant");
const { calculateDeliveryFee: calculateDeliveryFeeUtil } = require("../utils/deliveryFee");
const { assignDeliveryPartner } = require("../utils/assignDelivery");
const FraudFlag = require("../models/FraudFlag");
const { evaluateFraudRisk } = require("../utils/fraudCheck");

exports.calculateDeliveryFee = async (req, res) => {
  try {
    const { restaurantId } = req.body;
    const result = await calculateDeliveryFeeUtil(restaurantId);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};


// ✅ Place Order
exports.placeOrder = async (req, res) => {
  try {
    const { deliveryAddress } = req.body;

    const cart = await Cart.findOne({ user: req.user._id })
      .populate("items.menuItem")
      .populate("restaurant");

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Cart is empty"
      });
    }

    // Validate restaurant approved
    if (!cart.restaurant.isApproved) {
      return res.status(400).json({
        success: false,
        message: "Restaurant not approved"
      });
    }

    // Recalculate total securely
    const items = cart.items.map(item => ({
      menuItem: item.menuItem._id,
      name: item.menuItem.name,
      price: item.menuItem.price,
      quantity: item.quantity
    }));

    const totalAmount = items.reduce((total, item) => {
      return total + item.price * item.quantity;
    }, 0);

    const feeResult = await calculateDeliveryFeeUtil(cart.restaurant._id);

    const { riskScore, reasons } = await evaluateFraudRisk(
      req.user._id, 
      totalAmount + feeResult.finalFee,
      cart.items.reduce((acc, item) => acc + item.quantity, 0)
    );
    const fraudFlagged = riskScore >= 40;

    let order = await Order.create({
      user: req.user._id,
      restaurant: cart.restaurant._id,
      items,
      totalAmount: totalAmount + feeResult.finalFee,
      deliveryFee: feeResult.finalFee,
      surgeMultiplierApplied: feeResult.appliedMultiplier,
      deliveryAddress,
      riskScore,
      fraudFlagged,
      orderStatus: riskScore >= 70 ? "Pending" : "Pending", // Will be reviewed
      statusHistory: [{ status: "Pending" }]
    });

    if (fraudFlagged) {
      try {
        await FraudFlag.create({
          user: req.user._id,
          order: order._id,
          riskScore,
          reasons
        });
      } catch (err) {
        console.error("Failed to create FraudFlag:", err);
      }
    }

    restaurant.findByIdAndUpdate(cart.restaurant._id, { $inc: { popularityScore: 1 } }).catch(console.error);

    order.restaurant = cart.restaurant; // attach populated restaurant for location access
    order = await assignDeliveryPartner(order);

    // Clear cart after order
    await Cart.findOneAndDelete({ user: req.user._id });

    res.status(201).json({
      success: true,
      message: "Order placed successfully",
      data: order
    });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};



// ✅ Get My Orders
exports.getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate("restaurant", "name address image")
      .populate("deliveryPartner", "name phone rating")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: orders
    });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};



// ✅ Get Restaurant Orders
exports.getRestaurantOrders = async (req, res) => {
  try {
    const restaurants = await restaurant.find({ owner: req.user._id });

    if (!restaurants || restaurants.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found"
      });
    }

    const restaurantIds = restaurants.map(r => r._id);

    const orders = await Order.find({ restaurant: { $in: restaurantIds } })
      .populate("deliveryPartner", "name phone rating")
      .populate("user", "name email phone")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: orders
    });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ✅ Get Delivery Partner Orders
exports.getDeliveryOrders = async (req, res) => {
  try {
    const DeliveryPartner = require("../models/DeliveryPartner");
    const dp = await DeliveryPartner.findOne({ user: req.user._id });
    
    if (!dp) {
      return res.status(404).json({ success: false, message: "Delivery partner not found" });
    }

    const orders = await Order.find({ deliveryPartner: dp._id })
      .populate("restaurant", "name address location phone")
      .populate("user", "name email phone")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: orders,
      partner: dp
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.mockPayment = async (req, res) => {
  const { orderId } = req.body;

  const order = await Order.findById(orderId);

  order.paymentStatus = "Paid";
  order.orderStatus = "Confirmed";

  await order.save();

  res.status(200).json({
    success: true,
    message: "Mock payment successful"
  });
};

// ✅ Update Order Status (Restaurant Only)
exports.updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const orderId = req.params.id || req.params.orderId;

    const order = await Order.findById(orderId)
      .populate("restaurant");

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    let authorized = false;

    if (req.user.role === 'admin') {
      authorized = true;
    } else if (req.user.role === 'restaurant') {
      const Restaurant = await restaurant.findOne({ owner: req.user._id });
      if (Restaurant && Restaurant._id.toString() === order.restaurant._id.toString()) {
        authorized = true;
      }
    } else if (req.user.role === 'delivery') {
      const DeliveryPartner = require("../models/DeliveryPartner");
      const dp = await DeliveryPartner.findOne({ user: req.user._id });
      if (dp && order.deliveryPartner && dp._id.toString() === order.deliveryPartner.toString()) {
        authorized = true;
      }
    }

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this order"
      });
    }

    if (status === 'Cancelled') {
      if (req.user.role === 'restaurant') order.cancelledBy = 'restaurant';
      if (req.user.role === 'admin') order.cancelledBy = 'admin';
    }

    order.orderStatus = status;
    order.statusHistory.push({ status });
    await order.save();

    try {
      const socketUtil = require("../utils/socket");
      socketUtil.getIO().to(order.user.toString()).emit("orderStatusUpdate", {
        orderId: order._id,
        status: order.orderStatus,
        timestamp: new Date()
      });
    } catch (err) {
      console.error("Socket emit failed:", err);
    }

    res.status(200).json({
      success: true,
      message: "Order status updated",
      data: order
    });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.cancelOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    if (order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }
    if (order.orderStatus === "Delivered" || order.orderStatus === "Cancelled") {
      return res.status(400).json({ success: false, message: "Cannot cancel this order" });
    }
    
    order.orderStatus = "Cancelled";
    order.cancelledBy = "user";
    await order.save();

    // Evaluate potential risks on cancellation
    const { evaluateFraudRisk } = require("../utils/fraudCheck");
    const FraudFlag = require("../models/FraudFlag");
    const { riskScore, reasons } = await evaluateFraudRisk(req.user._id, order.totalAmount);
    
    if (riskScore >= 40) {
      order.fraudFlagged = true;
      order.riskScore = riskScore;
      await order.save();
      
      await FraudFlag.create({
        user: req.user._id,
        order: order._id,
        riskScore,
        reasons: [...reasons, "User cancelled order, triggering risk evaluation"]
      });
    }

    res.status(200).json({ success: true, message: "Order cancelled", data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
exports.getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.orderId).populate("deliveryPartner", "name phone rating");
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    
    // Authorization check
    let authorized = false;
    if (req.user.role === "admin") authorized = true;
    if (order.user.toString() === req.user._id.toString()) authorized = true;
    if (req.user.role === "restaurant") {
      const Restaurant = await restaurant.findOne({ owner: req.user._id });
      if (Restaurant && Restaurant._id.toString() === order.restaurant.toString()) {
        authorized = true;
      }
    }
    if (req.user.role === "delivery" && order.deliveryPartner) {
      const dp = await require("../models/DeliveryPartner").findOne({ user: req.user._id });
      if (dp && dp._id.toString() === order.deliveryPartner._id.toString()) {
        authorized = true;
      }
    }

    if (!authorized) {
      return res.status(403).json({ success: false, message: "Not authorized to view this order" });
    }

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
