const mongoose = require("mongoose");

const fraudFlagSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
  riskScore: { type: Number, required: true },
  reasons: [String],
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
}, { timestamps: true });

fraudFlagSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model("FraudFlag", fraudFlagSchema);
