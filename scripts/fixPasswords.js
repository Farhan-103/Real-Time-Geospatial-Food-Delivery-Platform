const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
require('dotenv').config();
const User = require('../src/models/User');

async function fixPasswords() {
  await mongoose.connect(process.env.MONGO_URL);
  
  const hashedPassword = await bcrypt.hash('password123', 10);
  
  for (let i = 1; i <= 4; i++) {
    const ownerEmail = `owner${i}@test.com`;
    await User.updateOne({ email: ownerEmail }, { password: hashedPassword });
    console.log(`Updated password for ${ownerEmail}`);
  }
  
  process.exit(0);
}

fixPasswords();
