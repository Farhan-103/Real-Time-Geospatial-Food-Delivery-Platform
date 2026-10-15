const SurgeConfig = require("../models/SurgeConfig");
const Order = require("../models/order");

exports.calculateDeliveryFee = async (restaurantId) => {
  let config = await SurgeConfig.findOne({ isActive: true });
  if (!config) {
    config = new SurgeConfig(); // use defaults in memory
  }

  const now = new Date();
  const currentHour = now.getHours().toString().padStart(2, '0');
  const currentMin = now.getMinutes().toString().padStart(2, '0');
  const currentTime = `${currentHour}:${currentMin}`;

  let timeMultiplier = 1;
  for (const window of config.peakHours) {
    if (currentTime >= window.start && currentTime <= window.end) {
      timeMultiplier = config.peakMultiplier;
      break;
    }
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const demandCount = await Order.countDocuments({
    restaurant: restaurantId,
    createdAt: { $gte: oneHourAgo }
  });

  let demandMultiplier = 1;
  if (demandCount >= config.highDemandThreshold) {
    demandMultiplier = config.highMultiplier;
  } else if (demandCount >= config.mediumDemandThreshold) {
    demandMultiplier = config.mediumMultiplier;
  }

  const appliedMultiplier = Math.min(timeMultiplier * demandMultiplier, config.maxMultiplier);
  const finalFee = Math.round(config.baseDeliveryFee * appliedMultiplier);

  return {
    baseFee: config.baseDeliveryFee,
    timeMultiplier,
    demandMultiplier,
    appliedMultiplier,
    finalFee
  };
};
