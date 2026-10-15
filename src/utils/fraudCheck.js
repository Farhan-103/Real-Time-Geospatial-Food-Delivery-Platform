const Order = require("../models/order");
const User = require("../models/User");

exports.evaluateFraudRisk = async (userId, orderTotal, itemsCount = 0) => {
  let riskScore = 0;
  const reasons = [];

  const now = Date.now();

  // 1. Unusually large order size
  if (itemsCount >= 20) {
    riskScore += 40;
    reasons.push(`Extremely high item count (${itemsCount} items) in a single order`);
  } else if (itemsCount >= 10) {
    riskScore += 20;
    reasons.push(`High item count (${itemsCount} items) in a single order`);
  }

  // 2. Multiple orders in short period
  const recentOrdersCount = await Order.countDocuments({
    user: userId,
    createdAt: { $gte: new Date(now - 10 * 60 * 1000) }
  });
  if (recentOrdersCount >= 3) {
    riskScore += 30;
    reasons.push("Multiple orders placed within 10 minutes");
  }

  // 3. Repeated order cancellations
  const recentCancellationsCount = await Order.countDocuments({
    user: userId,
    orderStatus: "Cancelled",
    updatedAt: { $gte: new Date(now - 24 * 60 * 60 * 1000) }
  });
  if (recentCancellationsCount >= 3) {
    riskScore += 25;
    reasons.push("3+ order cancellations within 24 hours");
  }

  // 4. Abnormal order value compared to history
  const pastOrders = await Order.find({
    user: userId,
    orderStatus: { $ne: "Cancelled" }
  });
  if (pastOrders.length >= 3) {
    const avgTotal = pastOrders.reduce((acc, curr) => acc + curr.totalAmount, 0) / pastOrders.length;
    if (orderTotal > 3 * avgTotal) {
      riskScore += 20;
      reasons.push(`Order value (₹${orderTotal}) is unusually high compared to user history (avg: ₹${avgTotal.toFixed(0)})`);
    }
  }

  // 5. New user restrictions
  const user = await User.findById(userId);
  if (user) {
    const isNewUser = (now - new Date(user.createdAt).getTime()) < 60 * 60 * 1000;
    if (isNewUser && pastOrders.length >= 1) {
      riskScore += 15;
      reasons.push("New account placing multiple orders rapidly");
    }
    // High value for completely new user
    if (isNewUser && pastOrders.length === 0 && orderTotal > 3000) {
      riskScore += 40;
      reasons.push(`New account placed extremely high value first order (₹${orderTotal})`);
    }
  }

  return {
    riskScore: Math.min(riskScore, 100),
    reasons
  };
};
