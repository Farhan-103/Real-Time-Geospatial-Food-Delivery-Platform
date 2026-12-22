// Measure actual search and recommendation plans using an isolated temporary mongod.
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import { connectDb } from '../src/config/db.js';
import { validateEnv } from '../src/config/env.js';
import { Restaurant } from '../src/models/Restaurant.js';
import { searchPipeline } from '../src/services/searchService.js';
import { recommendationPipeline } from '../src/services/recommendationService.js';
import { seedGrid } from '../tests/restaurantFactory.js';

// Walk only the winning plan and its execution stages. Raw explain data includes private locations.
function stages(node, names) {
  if (!node || typeof node !== 'object') return;
  if (node.stage) names.add(node.stage);
  for (const key of [
    'queryPlan',
    'inputStage',
    'inputStages',
    'children',
    'outerStage',
    'innerStage',
  ]) {
    const child = node[key];
    if (Array.isArray(child)) {
      for (const entry of child) stages(entry, names);
    } else stages(child, names);
  }
}
// Report stage names and document counts without printing database records or coordinates.
async function measure(label, pipeline) {
  const result = await Restaurant.aggregate(pipeline).explain('executionStats');
  const first = result.stages?.[0];
  const cursor = first?.$geoNearCursor ?? first?.$cursor ?? result;
  const names = new Set();
  stages(cursor.queryPlanner?.winningPlan, names);
  stages(cursor.executionStats?.executionStages, names);
  const docs = cursor.executionStats?.totalDocsExamined;
  console.info(label, [...names].join(' > '), 'documents examined', docs);
  if (!Number.isInteger(docs) || names.has('COLLSCAN') || !names.has('GEO_NEAR_2DSPHERE'))
    throw new Error('Unexpected query plan');
}
// Seed only a temporary database and exercise the same pipelines used by the HTTP routes.
async function run() {
  process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
  const db = await MongoMemoryServer.create({ instance: { launchTimeout: 45000 } });
  try {
    const env = validateEnv({
      NODE_ENV: 'test',
      JWT_SECRET: randomBytes(32).toString('hex'),
      NOMINATIM_USER_AGENT: 'Demo (test@example.org)',
      MONGO_URI: db.getUri(),
      MONGO_DB_NAME: 'explain',
    });
    await connectDb(env);
    const center = { lat: 30, lng: 20 };
    console.info('Synthetic restaurants', await seedGrid(center, env.MAP_SIDE_KM));
    await measure('Nearby', searchPipeline(center, {}, env));
    await measure(
      'Filtered',
      searchPipeline(
        center,
        {
          cuisine: 'indian,pizza',
          minRating: 4,
          maxPrice: 450,
          maxTime: 35,
          q: 'Demo',
          sort: 'rating',
        },
        env,
      ),
    );
    await measure('Recommended', recommendationPipeline(center, env));
  } finally {
    await mongoose.disconnect();
    await db.stop();
  }
}
try {
  await run();
} catch {
  console.error(
    'Unable to verify indexed plans. Check the cached MongoDB binary and geo index.',
  );
  process.exitCode = 1;
}
