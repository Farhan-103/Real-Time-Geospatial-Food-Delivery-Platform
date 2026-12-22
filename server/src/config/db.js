// Connect scripts and the HTTP server to the selected Mongo database.
import mongoose from 'mongoose';
import * as models from '../models/index.js';
// Wait for indexes, including unique email and partial ownership constraints.
export async function connectDb(env) {
  await mongoose.connect(env.MONGO_URI, {
    dbName: env.MONGO_DB_NAME,
    serverSelectionTimeoutMS: 8000,
  });
  for (const Model of Object.values(models)) await Model.init();
}
// Create missing indexes without dropping existing data or indexes.
export async function syncIndexes() {
  for (const Model of Object.values(models)) await Model.createIndexes();
}
