const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    restaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
    },
    items: [
      {
        menuItem: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Menu",
        },
        name: String,
        price: Number,
        quantity: Number,
      },
    ],
    totalAmount: {
      type: Number,
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed"],
      default: "Pending",
    },
    orderStatus: {
      type: String,
      enum: [
        "Pending",
        "Confirmed",
        "Preparing",
        "Out for Delivery",
        "Delivered",
        "Cancelled",
      ],
      default: "Pending",
    },
    deliveryAddress: {
      type: String,
      required: true,
    },
    deliveryFee: {
      type: Number,
      default: 0,
    },
    surgeMultiplierApplied: {
      type: Number,
      default: 1,
    },
    deliveryPartner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DeliveryPartner",
      default: null
    },
    declinedBy: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "DeliveryPartner"
    }],
    riskScore: {
      type: Number,
      default: 0
    },
    fraudFlagged: {
      type: Boolean,
      default: false
    },
    cancelledBy: {
      type: String,
      enum: ['user', 'admin', 'restaurant', null],
      default: null
    },
    statusHistory: [{
      status: String,
      timestamp: {
        type: Date,
        default: Date.now
      }
    }]
  },
  { timestamps: true },
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ riskScore: -1, fraudFlagged: 1 });

module.exports = mongoose.model("Order", orderSchema);
