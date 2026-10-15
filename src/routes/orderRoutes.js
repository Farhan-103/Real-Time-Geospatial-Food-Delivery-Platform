const express = require("express");
const router = express.Router();

const { protect, authorize } = require("../middleware/authMiddleware");
const {
  placeOrder,
  getMyOrders,
  getRestaurantOrders,
  updateOrderStatus,
  mockPayment,
  calculateDeliveryFee,
  cancelOrder,
  getOrderById,
  getDeliveryOrders
} = require("../controllers/orderController");
const { declineDelivery } = require("../controllers/deliveryController");

router.use(protect);

router.post("/calculate-delivery-fee", authorize("user"), calculateDeliveryFee);
router.post("/", authorize("user"), placeOrder);
router.post("/create", authorize("user"), placeOrder);
router.post("/cancel/:orderId", authorize("user"), cancelOrder);
router.get("/my", authorize("user"), getMyOrders);
router.get("/delivery", authorize("delivery"), getDeliveryOrders);
router.post("/verify", authorize("user"), mockPayment);
router.get("/restaurant", authorize("restaurant", "admin"), getRestaurantOrders);
router.put("/:id/status", authorize("restaurant", "admin", "delivery"), updateOrderStatus);
router.put("/update-status/:orderId", authorize("restaurant", "admin", "delivery"), updateOrderStatus);
router.post("/:id/decline-delivery", authorize("delivery"), declineDelivery);
router.get("/:orderId", getOrderById);

module.exports = router;
