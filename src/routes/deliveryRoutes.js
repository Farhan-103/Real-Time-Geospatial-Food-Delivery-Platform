const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middleware/authMiddleware");
const { setStatus } = require("../controllers/deliveryController");

router.use(protect);
router.put("/set-status", authorize("delivery"), setStatus);

module.exports = router;
