const mongoose = require("mongoose");

const deliveryPartnerSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  name: { type: String, required: true },
  phone: String,
  currentLocation: {
    type: { type: String, enum: ["Point"], default: "Point" },
    coordinates: { type: [Number], default: [0, 0] }
  },
  isAvailable: { type: Boolean, default: true },
  currentOrderCount: { type: Number, default: 0 },
  maxConcurrentOrders: { type: Number, default: 3 },
  rating: { type: Number, default: 5 }
}, { timestamps: true });

deliveryPartnerSchema.index({ currentLocation: "2dsphere" });
deliveryPartnerSchema.index({ isAvailable: 1 });

module.exports = mongoose.model("DeliveryPartner", deliveryPartnerSchema);
