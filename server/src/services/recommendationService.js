// Rank visible restaurants in the same square used by customer search.
import { Restaurant } from '../models/Restaurant.js';
import { nearbyStages, summary } from './searchService.js';

// Weight the restaurant rating by its review count and the configured global prior.
export function recommendationPipeline(center, env) {
  const m = env.RECO_MIN_VOTES;
  const average = env.RECO_GLOBAL_AVG;
  const denominator = { $add: ['$ratingCount', m] };
  return [
    ...nearbyStages(center, env),
    // With zero reviews the restaurant receives exactly the global average.
    {
      $addFields: {
        score: {
          $add: [
            { $multiply: [{ $divide: ['$ratingCount', denominator] }, '$rating'] },
            { $multiply: [{ $divide: [m, denominator] }, average] },
          ],
        },
      },
    },
    { $sort: { score: -1, distanceMeters: 1, _id: 1 } },
    { $limit: 10 },
  ];
}
// Keep the ranking score private and return at most ten public summaries.
export async function recommended(center, env) {
  const rows = await Restaurant.aggregate(recommendationPipeline(center, env));
  return rows.map(summary);
}
