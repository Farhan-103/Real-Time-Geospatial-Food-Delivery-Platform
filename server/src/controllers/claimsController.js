// Return the two public claim responses without exposing contact data.
import { available, submit } from '../services/claimService.js';
// List unclaimed restaurants matching the supplied name.
export async function restaurants(req, res) {
  res.json({ data: await available(req.input.q) });
}
// Submit the checked owner details and return a pending claim id.
export async function submitClaim(req, res) {
  res.status(201).json({ data: await submit(req.input) });
}
