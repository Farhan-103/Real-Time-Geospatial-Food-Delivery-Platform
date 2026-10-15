const mongoose = require('mongoose');
require('dotenv').config();
const Restaurant = require('../src/models/restaurant');
const Menu = require('../src/models/Menu');
const User = require('../src/models/User');

const dummyRestaurants = [
  {
    name: "Burger King",
    address: "Times Square",
    city: "New York",
    cuisine: ["American", "Fast Food"],
    rating: 4.2,
    popularityScore: 90,
    avgDeliveryTime: 25,
    isApproved: true,
    image: "https://images.unsplash.com/photo-1571091718767-18b5b1457add?w=500&q=80",
    menu: [
      { name: "Whopper Meal", price: 499, description: "Flame-grilled beef patty, topped with tomatoes, fresh cut lettuce, mayo, pickles.", isVeg: false, image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&q=80" },
      { name: "Chicken Royale", price: 349, description: "Crispy chicken patty with lettuce and creamy mayo.", isVeg: false, image: "https://images.unsplash.com/photo-1615486171439-d3e8e192a2a0?w=500&q=80" },
      { name: "Veggie Burger", price: 249, description: "Plant-based patty with fresh veggies.", isVeg: true, image: "https://images.unsplash.com/photo-1550547660-d9450f859349?w=500&q=80" }
    ]
  },
  {
    name: "Sushi Master",
    address: "Downtown",
    city: "New York",
    cuisine: ["Japanese", "Sushi", "Asian"],
    rating: 4.8,
    popularityScore: 85,
    avgDeliveryTime: 40,
    isApproved: true,
    image: "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=500&q=80",
    menu: [
      { name: "Dragon Roll", price: 899, description: "Eel and cucumber inside, avocado outside.", isVeg: false, image: "https://images.unsplash.com/photo-1553621042-f6e147245754?w=500&q=80" },
      { name: "Spicy Tuna Roll", price: 699, description: "Fresh tuna with spicy mayo.", isVeg: false, image: "https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?w=500&q=80" },
      { name: "Miso Soup", price: 199, description: "Traditional Japanese soup.", isVeg: true, image: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=500&q=80" }
    ]
  },
  {
    name: "Pizza Heaven",
    address: "Little Italy",
    city: "New York",
    cuisine: ["Italian", "Pizza"],
    rating: 4.5,
    popularityScore: 95,
    avgDeliveryTime: 30,
    isApproved: true,
    image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=500&q=80",
    menu: [
      { name: "Margherita Pizza", price: 399, description: "Classic cheese and tomato pizza.", isVeg: true, image: "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=500&q=80" },
      { name: "Pepperoni Pizza", price: 549, description: "Loaded with pepperoni and mozzarella.", isVeg: false, image: "https://images.unsplash.com/photo-1628840042765-356cda07504e?w=500&q=80" },
      { name: "Garlic Bread", price: 149, description: "Freshly baked bread with garlic butter.", isVeg: true, image: "https://images.unsplash.com/photo-1573140247632-f8fd74997d5c?w=500&q=80" }
    ]
  },
  {
    name: "Green Bowl (Pure Veg)",
    address: "Uptown",
    city: "New York",
    cuisine: ["Healthy", "Salads"],
    rating: 4.6,
    popularityScore: 70,
    avgDeliveryTime: 20,
    isApproved: true,
    image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=500&q=80",
    menu: [
      { name: "Quinoa Salad", price: 349, description: "Fresh quinoa with veggies and lemon dressing.", isVeg: true, image: "https://images.unsplash.com/photo-1505253716362-afaea1d3d1af?w=500&q=80" },
      { name: "Acai Bowl", price: 449, description: "Acai berries topped with granola and fruits.", isVeg: true, image: "https://images.unsplash.com/photo-1590165482129-1b8b27698780?w=500&q=80" },
      { name: "Avocado Toast", price: 299, description: "Smashed avocado on sourdough bread.", isVeg: true, image: "https://images.unsplash.com/photo-1603048297172-c92544798d5e?w=500&q=80" }
    ]
  }
];

async function seed() {
  try {
    await mongoose.connect(process.env.MONGO_URL);
    console.log('Connected to DB. Cleaning up old data...');
    
    await Restaurant.deleteMany({});
    await Menu.deleteMany({});
    
    console.log('Seeding new diverse data...');
    let owner = await User.findOne({ role: 'restaurant' });
    if (!owner) {
      owner = await User.create({ name: 'Dummy Owner', email: 'owner@test.com', password: 'password123', role: 'restaurant' });
    }

    for (const rData of dummyRestaurants) {
      const menuData = rData.menu;
      delete rData.menu;
      
      rData.owner = owner._id;
      const rest = await Restaurant.create(rData);
      
      for(const item of menuData) {
        item.restaurant = rest._id;
        await Menu.create(item);
      }
      console.log(`Seeded: ${rData.name} with ${menuData.length} items.`);
    }
    
    console.log('Seeding complete!');
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

seed();
