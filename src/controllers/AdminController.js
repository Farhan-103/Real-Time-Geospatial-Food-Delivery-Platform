const Order = require("../models/order");
const User = require("../models/User");
const restaurant = require("../models/restaurant");

exports.getallUsers = async (req, res) => {
  try {
    const users = await User.find().select("-password");
    res.status(200).json({
      success: true,
      data: users,
      count: users.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

exports.toggleBlockUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.isBlocked = !user.isBlocked;
    await user.save();

    res.status(200).json({
      success: true,
      message: `User ${user.isBlocked ? "blocked" : "unblocked"} successfully`,
      data: user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

exports.approveRestaurant = async (req, res) => {
  try {
    const Restaurant = await restaurant.findById(req.params.id);

    if (!Restaurant) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    Restaurant.isApproved = !Restaurant.isApproved;
    await Restaurant.save();

    res.status(200).json({
      success: true,
      message: `Restaurant ${Restaurant.isApproved ? "approved" : "disapproved"} successfully`,
      data: Restaurant,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
exports.getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email")
      .populate("restaurant", "name");
    res.status(200).json({
      success: true,
      data: orders,
      count: orders.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

exports.getPlatformStatistics = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalRestaurants = await restaurant.countDocuments();
    const totalOrders = await Order.countDocuments();
    const totalRevenue = await Order.aggregate([
      { $match: { paymentStatus: "Paid" } },
      { $group: { _id: null, totalRevenue: { $sum: "$totalAmount" } } },
    ]);
    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalRestaurants,
        totalOrders,
        totalRevenue:
          totalRevenue.length > 0 ? totalRevenue[0].totalRevenue : 0,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
exports.adminCreateRestaurant = async (req, res) => {
  try {
    const data = { ...req.body, isApproved: true };
    if (!data.owner) {
      data.owner = req.user._id; 
    }
    const createdRestaurant = await restaurant.create(data);
    res.status(201).json({ success: true, message: "Restaurant created successfully", data: createdRestaurant });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.adminUpdateRestaurant = async (req, res) => {
  try {
    const updatedRestaurant = await restaurant.findByIdAndUpdate(req.params.restaurantId, req.body, { new: true });
    if (!updatedRestaurant) {
      return res.status(404).json({ success: false, message: "Restaurant not found" });
    }
    res.status(200).json({ success: true, message: "Restaurant updated successfully", data: updatedRestaurant });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
const SurgeConfig = require("../models/SurgeConfig");

exports.getSurgeSettings = async (req, res) => {
  try {
    let config = await SurgeConfig.findOne({ isActive: true });
    if (!config) {
      config = await SurgeConfig.create({});
    }
    res.status(200).json({ success: true, data: config });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateSurgeSettings = async (req, res) => {
  try {
    let config = await SurgeConfig.findOne({ isActive: true });
    if (!config) {
      config = await SurgeConfig.create({});
    }
    const updatedConfig = await SurgeConfig.findByIdAndUpdate(config._id, req.body, { new: true });
    res.status(200).json({ success: true, data: updatedConfig });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
const FraudFlag = require("../models/FraudFlag");

exports.getFraudOrders = async (req, res) => {
  try {
    const fraudFlags = await FraudFlag.find({ status: "pending" })
      .populate("user", "name email")
      .populate("order")
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: fraudFlags.length, data: fraudFlags });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.handleFraudAction = async (req, res) => {
  try {
    const { action } = req.body;
    const flag = await FraudFlag.findById(req.params.id)
      .populate("order")
      .populate("user");

    if (!flag) {
      return res.status(404).json({ success: false, message: "Fraud flag not found" });
    }

    if (action === "approve") {
      flag.status = "approved";
    } else if (action === "reject") {
      flag.status = "rejected";
      if (flag.order) {
        flag.order.orderStatus = "Cancelled";
        flag.order.cancelledBy = "admin";
        if (flag.order.paymentStatus === "Paid") {
          flag.order.paymentStatus = "Failed";
        }
        await flag.order.save();
      }
    } else if (action === "restrict_user") {
      flag.status = "rejected";
      if (flag.user) {
        flag.user.isBlocked = true;
        await flag.user.save();
      }
      if (flag.order) {
        flag.order.orderStatus = "Cancelled";
        flag.order.cancelledBy = "admin";
        await flag.order.save();
      }
    } else {
      return res.status(400).json({ success: false, message: "Invalid action" });
    }

    flag.reviewedBy = req.user._id;
    await flag.save();

    res.status(200).json({ success: true, message: `Fraud flag ${action}d`, data: flag });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
