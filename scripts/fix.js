const fs = require('fs');
const file = 'src/controllers/restaurantController.js';
let content = fs.readFileSync(file, 'utf8');

const regex = /exports\.getAllRestaurants = async \(req, res\) => \{[\s\S]*?exports\.getRecommendations = async \(req, res\) => \{/;
content = content.replace(regex, `exports.getAllRestaurants = async (req, res) => {
  try {
    const { city, page = 1, limit = 10 } = req.query;
    const query = { isApproved: true };
    if (city) {
      query.city = city;
    }
    const restaurants = await restaurant
      .find(query)
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      data: restaurants,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const Order = require("../models/order");

exports.getRecommendations = async (req, res) => {`);

fs.writeFileSync(file, content);
