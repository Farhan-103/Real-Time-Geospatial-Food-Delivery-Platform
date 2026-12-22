// Expose claim decisions to authorized administrators.
import { listClaims } from '../services/claimService.js';
import { review } from '../services/claimReview.js';
// Return the selected claim page and its total count.
export async function claims(req, res) {
  res.json(await listClaims(req.input));
}
// Protect the one-time credential response from browser caching.
export async function approve(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json({ data: await review(req.input.id, req.user.id, true, req.app.locals.env) });
}
// Reject a pending claim and return its updated public fields.
export async function reject(req, res) {
  res.json({ data: await review(req.input.id, req.user.id, false, req.app.locals.env) });
}
