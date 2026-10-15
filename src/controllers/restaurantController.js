const restaurant = require("../models/restaurant");
const Order = require("../models/order");

exports.createRestaurant = async (req, res) => {
  try {
    const { name, address, city, cuisine, image, location } = req.body;
    if (!name || !address || !city || !cuisine) {
      return res.status(400).json({ success: false, message: "Missing required fields" });
    }
    const existingRestaurant = await restaurant.findOne({ owner: req.user._id });
    if (existingRestaurant) {
      return res.status(400).json({ success: false, message: "You already have a restaurant registered" });
    }
    const createdRestaurant = await restaurant.create({
      ...req.body,
      owner: req.user._id,
    });
    res.status(201).json({ success: true, message: "Restaurant created successfully", data: createdRestaurant });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error creating restaurant", error: error.message });
  }
};

exports.getMyRestaurant = async (req, res) => {
  try {
    const Restaurant = await restaurant.findOne({ owner: req.user._id });
    if (!Restaurant) {
      return res.status(404).json({ success: false, message: "You don't have a restaurant registered" });
    }
    res.status(200).json({ success: true, data: Restaurant });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error fetching restaurant", error: error.message });
  }
};

exports.updateRestaurant = async (req, res) => {
  try {
    const Restaurant = await restaurant.findOne({ owner: req.user._id });
    if (!Restaurant) {
      return res.status(404).json({ success: false, message: "You don't have a restaurant registered" });
    }
    if (Restaurant.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "You are not authorized to update this restaurant" });
    }
    const updatedRestaurant = await restaurant.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.status(200).json({ success: true, message: "Restaurant updated successfully", data: updatedRestaurant });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error updating restaurant", error: error.message });
  }
};

exports.getAllRestaurants = async (req, res) => {
  try {
    const { city, page = 1, limit = 10 } = req.query;
    let matchStage = { isApproved: true };
    if (city) {
      matchStage.city = city;
    }
    
    const restaurants = await restaurant.aggregate([
      { $match: matchStage },
      {
        $lookup: {
          from: "menus",
          localField: "_id",
          foreignField: "restaurant",
          as: "menuItems"
        }
      },
      { $sort: { createdAt: -1 } },
      { $skip: (Number(page) - 1) * Number(limit) },
      { $limit: Number(limit) }
    ]);
    
    res.status(200).json({ success: true, data: restaurants });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getRecommendations = async (req, res) => {
  try {
    const { userId } = req.params;
    const totalOrders = await Order.countDocuments({ user: userId });
    
    if (totalOrders === 0) {
      const results = await restaurant.aggregate([
        { $match: { isApproved: true } },
        { $lookup: { from: "menus", localField: "_id", foreignField: "restaurant", as: "menuItems" } },
        { $sort: { rating: -1, popularityScore: -1 } },
        { $limit: 10 }
      ]);
      return res.status(200).json({ success: true, strategy: "popular", data: results });
    }
    
    const mongoose = require("mongoose");
    const userObjectId = new mongoose.Types.ObjectId(userId);

    const cuisineAgg = await Order.aggregate([
      { $match: { user: userObjectId } },
      { $lookup: { from: "restaurants", localField: "restaurant", foreignField: "_id", as: "restaurantDoc" } },
      { $unwind: "$restaurantDoc" },
      { $unwind: { path: "$restaurantDoc.cuisine", preserveNullAndEmptyArrays: false } },
      { $group: { _id: "$restaurantDoc.cuisine", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 3 }
    ]);
    const topCuisines = cuisineAgg.map(c => c._id);

    const orderedResAgg = await Order.aggregate([
      { $match: { user: userObjectId } },
      { $group: { _id: null, restaurants: { $addToSet: "$restaurant" } } }
    ]);
    const orderedRestaurantIds = orderedResAgg.length > 0 ? orderedResAgg[0].restaurants : [];

    let results = [];
    if (topCuisines.length > 0) {
      results = await restaurant.aggregate([
        { $match: { isApproved: true, cuisine: { $in: topCuisines }, _id: { $nin: orderedRestaurantIds } } },
        { $lookup: { from: "menus", localField: "_id", foreignField: "restaurant", as: "menuItems" } },
        { 
          $addFields: { 
            matchedCuisineCount: { $size: { $setIntersection: ["$cuisine", topCuisines] } },
            score: { 
              $add: [
                { $multiply: [{ $size: { $setIntersection: ["$cuisine", topCuisines] } }, 3] },
                { $multiply: ["$rating", 2] },
                { $multiply: ["$popularityScore", 0.1] }
              ] 
            } 
          } 
        },
        { $sort: { score: -1 } },
        { $limit: 10 }
      ]);
    }

    if (results.length === 0) {
      results = await restaurant.aggregate([
        { $match: { isApproved: true } },
        { $lookup: { from: "menus", localField: "_id", foreignField: "restaurant", as: "menuItems" } },
        { $sort: { rating: -1, popularityScore: -1 } },
        { $limit: 10 }
      ]);
      return res.status(200).json({ success: true, strategy: "popular", data: results });
    }

    return res.status(200).json({ success: true, strategy: "personalized", topCuisines, data: results });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getRestaurantById = async (req, res) => {
  try {
    const r = await restaurant.findById(req.params.id);
    if (!r) {
      return res.status(404).json({ success: false, message: "Restaurant not found" });
    }
    res.status(200).json({ success: true, data: r });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.searchRestaurants = async (req, res) => {
  try {
    const { cuisine, rating, maxDeliveryTime, isVeg, minPrice, maxPrice, city, q, sortBy, page = 1, limit = 10 } = req.query;
    
    let matchStage = { isApproved: true };
    if (city) matchStage.city = city;
    if (cuisine) {
      const cuisineArray = Array.isArray(cuisine) ? cuisine : cuisine.split(',');
      matchStage.cuisine = { $in: cuisineArray.map(c => new RegExp("^" + c + "$", 'i')) };
    }
    if (rating) matchStage.rating = { $gte: Number(rating) };
    if (maxDeliveryTime) matchStage.avgDeliveryTime = { $lte: Number(maxDeliveryTime) };

    const pipeline = [
      { $match: matchStage },
      {
        $lookup: {
          from: "menus",
          localField: "_id",
          foreignField: "restaurant",
          as: "menuItems"
        }
      }
    ];

    if (q) {
      pipeline.push({
        $match: {
          $or: [
            { name: { $regex: q, $options: 'i' } },
            { cuisine: { $regex: q, $options: 'i' } },
            { "menuItems.name": { $regex: q, $options: 'i' } }
          ]
        }
      });
      
      pipeline.push({
        $addFields: {
          matchedItems: {
            $filter: {
              input: "$menuItems",
              as: "item",
              cond: {
                $regexMatch: { input: "$$item.name", regex: q, options: "i" }
              }
            }
          }
        }
      });
    }

    if (isVeg === 'true') {
      pipeline.push({
        $match: {
          "menuItems.isVeg": true
        }
      });
    }

    pipeline.push({
      $addFields: {
        avgPrice: { $avg: "$menuItems.price" }
      }
    });

    if (minPrice || maxPrice) {
      const priceMatch = {};
      if (minPrice) priceMatch.$gte = Number(minPrice);
      if (maxPrice) priceMatch.$lte = Number(maxPrice);
      pipeline.push({
        $match: { avgPrice: priceMatch }
      });
    }

    pipeline.push({
      $project: {
        menuItems: 0 
      }
    });

    let sortStage = { rating: -1 };
    if (sortBy === "popularity") sortStage = { popularityScore: -1 };
    else if (sortBy === "deliveryTime") sortStage = { avgDeliveryTime: 1 };
    
    pipeline.push({ $sort: sortStage });
    pipeline.push({ $skip: (Number(page) - 1) * Number(limit) });
    pipeline.push({ $limit: Number(limit) });

    const restaurant = require("../models/restaurant"); 
    const results = await restaurant.aggregate(pipeline);

    res.status(200).json({
      success: true,
      count: results.length,
      page: Number(page),
      data: results
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
