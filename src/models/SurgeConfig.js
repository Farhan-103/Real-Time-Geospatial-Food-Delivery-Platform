const mongoose = require("mongoose");

const surgeConfigSchema = new mongoose.Schema({
  baseDeliveryFee: { type: Number, default: 25 },
  peakHours: { 
    type: [{ start: String, end: String }], 
    default: [{ start: "12:00", end: "15:00" }, { start: "19:00", end: "22:00" }] 
  },
  peakMultiplier: { type: Number, default: 1.5 },
  mediumDemandThreshold: { type: Number, default: 5 },
  highDemandThreshold: { type: Number, default: 15 },
  mediumMultiplier: { type: Number, default: 1.2 },
  highMultiplier: { type: Number, default: 1.8 },
  maxMultiplier: { type: Number, default: 2.5 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model("SurgeConfig", surgeConfigSchema);
