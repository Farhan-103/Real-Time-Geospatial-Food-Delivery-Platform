const express = require("express");
const router = express.Router();

const { protect, authorize } = require("../middleware/authMiddleware");
const {
  getallUsers,
  toggleBlockUser,
  approveRestaurant,
  getAllOrders,
  getPlatformStatistics,
  adminCreateRestaurant,
  adminUpdateRestaurant,
  getSurgeSettings,
  updateSurgeSettings,
  getFraudOrders,
  handleFraudAction,
} = require("../controllers/AdminController");

router.use(protect);
router.use(authorize("admin"));

router.get("/fraud/orders", getFraudOrders);
router.put("/fraud/orders/:id/action", handleFraudAction);
router.get("/surge-settings", getSurgeSettings);
router.put("/surge-settings", updateSurgeSettings);
router.get("/", getallUsers);
router.put("/users/:id/block", toggleBlockUser);
router.put("/restaurant/:id/approve", approveRestaurant);
router.post("/restaurants/create", adminCreateRestaurant);
router.put("/restaurants/update/:restaurantId", adminUpdateRestaurant);
router.get("/statistics", getPlatformStatistics);
router.get("/orders", getAllOrders);

module.exports = router;
