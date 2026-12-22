// Coordinate admin decisions and undo incomplete ownership changes without transactions.
import { randomBytes } from 'node:crypto';
import { ClaimRequest, Restaurant, User } from '../models/index.js';
import { hashPassword, password } from '../utils/passwords.js';
import { HttpError } from '../utils/httpError.js';
import { claimView, emailConflict, unavailable } from './claimService.js';
const reviewing = new Set();

// Build a conflict response for an already decided or busy claim.
function conflict() {
  return new HttpError(
    409,
    'INVALID_TRANSITION',
    'Claim is no longer pending or is under review',
  );
}

// Create a forced-change owner and return the temporary password only to this caller.
async function newOwner(claim, env) {
  let tempPassword;
  // Twelve random bytes encode to exactly sixteen URL-safe characters.
  do {
    tempPassword = randomBytes(12).toString('base64url');
  } while (password.validate(tempPassword).error);
  const passwordHash = await hashPassword(tempPassword, env);
  try {
    const user = await User.create({
      name: claim.ownerName,
      email: claim.ownerEmail,
      role: 'restaurant',
      passwordHash,
      mustChangePassword: true,
    });
    return { owner: { id: user.id, email: user.email }, tempPassword };
  } catch (error) {
    if (error.code === 11000) throw emailConflict();
    throw error;
  }
}

// Attach the new owner only to a still-pending restaurant and finalize the claim.
async function approve(claim, restaurant, reviewer, env) {
  const credentials = await newOwner(claim, env);
  const owner = credentials.owner.id;
  try {
    const linked = await Restaurant.updateOne(
      { _id: restaurant.id, status: 'PENDING_CLAIM', owner: null },
      { $set: { status: 'APPROVED', owner } },
    );
    if (!linked.matchedCount) throw unavailable();
    const saved = await ClaimRequest.findOneAndUpdate(
      { _id: claim.id, status: 'PENDING' },
      {
        $set: {
          status: 'APPROVED',
          createdUser: owner,
          reviewedBy: reviewer,
          reviewedAt: new Date(),
        },
      },
      { new: true },
    );
    if (!saved) throw conflict();
    return { claim: claimView(saved, restaurant), ...credentials };
  } catch (error) {
    // Undo only our link, never another reviewer's account or restaurant.
    try {
      await Restaurant.updateOne(
        { _id: restaurant.id, status: 'APPROVED', owner },
        { $set: { status: 'PENDING_CLAIM', owner: null } },
      );
    } finally {
      await User.deleteOne({ _id: owner, role: 'restaurant', mustChangePassword: true });
    }
    throw error;
  }
}

// Finish the old claim before allowing a new public submission.
async function reject(claim, restaurant, reviewer) {
  const saved = await ClaimRequest.findOneAndUpdate(
    { _id: claim.id, status: 'PENDING' },
    { $set: { status: 'REJECTED', reviewedBy: reviewer, reviewedAt: new Date() } },
    { new: true },
  );
  if (!saved) throw conflict();
  try {
    const released = await Restaurant.updateOne(
      { _id: restaurant.id, status: 'PENDING_CLAIM', owner: null },
      { $set: { status: 'UNCLAIMED' } },
    );
    if (!released.matchedCount) throw unavailable();
  } catch (error) {
    await ClaimRequest.updateOne(
      { _id: claim.id, status: 'REJECTED', reviewedBy: reviewer },
      { $set: { status: 'PENDING', reviewedBy: null, reviewedAt: null } },
    );
    throw error;
  }
  return { claim: claimView(saved, restaurant) };
}

// Block overlapping decisions in this process and check both records before writing.
export async function review(id, reviewer, approveIt, env) {
  if (reviewing.has(id)) throw conflict();
  reviewing.add(id);
  try {
    const claim = await ClaimRequest.findById(id);
    if (!claim) throw new HttpError(404, 'NOT_FOUND', 'Claim not found');
    if (claim.status !== 'PENDING') throw conflict();
    const restaurant = await Restaurant.findOne({
      _id: claim.restaurant,
      status: 'PENDING_CLAIM',
      owner: null,
    });
    if (!restaurant) throw unavailable();
    // Await the writes before releasing the review lock in finally.
    if (approveIt) return await approve(claim, restaurant, reviewer, env);
    return await reject(claim, restaurant, reviewer);
  } finally {
    reviewing.delete(id);
  }
}
