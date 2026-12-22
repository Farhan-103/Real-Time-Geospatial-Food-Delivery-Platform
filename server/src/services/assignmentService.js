// Search from the restaurant and move one order through nearest-agent offers and retries.
import { Order, Restaurant, DeliveryAgent } from '../models/index.js';
import { clearTimer, schedule, withOrder } from '../jobs/timers.js';
import { emitToRoom } from '../sockets/realtime.js';
import { HttpError } from '../utils/httpError.js';
import { publishAgentStatus } from './agentService.js';
import { logAssignment } from './assignmentLog.js';
import { offerView, waiting } from './deliveryViews.js';
import { progress, expired, releaseAgent } from './assignmentEvents.js';

// Use a single conflict response for late or competing console actions.
export function offerExpired() {
  return new HttpError(409, 'OFFER_EXPIRED', 'This offer is no longer available');
}

// Reserve the nearest free agent with a conditional write shared by all orders.
async function reserve(order, shop, env) {
  const candidates = await DeliveryAgent.find({
    status: 'FREE',
    _id: { $nin: order.assignment.declinedAgents },
    location: { $near: { $geometry: shop.location, $maxDistance: env.ASSIGN_MAX_DISTANCE_M } },
  }).limit(5);
  for (const candidate of candidates) {
    // If a refresh moved this agent, do not assign using the stale location.
    const agent = await DeliveryAgent.findOneAndUpdate(
      { _id: candidate.id, status: 'FREE', location: candidate.location },
      { $set: { status: 'OFFERED', currentOrder: order.id } },
      { new: true },
    );
    if (agent) return agent;
  }
  return null;
}

// Schedule a fresh round or record exhaustion after the configured total number of rounds.
async function exhausted(order, shop, env, filter) {
  const retry = order.assignment.round < env.MAX_ASSIGN_RETRIES;
  const fields = retry
    ? {
        'assignment.round': order.assignment.round + 1,
        'assignment.declinedAgents': [],
        'assignment.nextRetryAt': new Date(Date.now() + env.ASSIGN_RETRY_DELAY_SECONDS * 1000),
      }
    : { 'assignment.state': 'NO_AGENT', 'assignment.nextRetryAt': null };
  const saved = await Order.findOneAndUpdate(filter, { $set: fields }, { new: true });
  if (!saved) return null;
  if (retry) arm(saved, env);
  else {
    clearTimer(saved.id);
    await logAssignment({ order: saved, restaurant: shop, type: 'NO_AGENT' });
    progress(saved);
  }
  return saved;
}

// Call inside the order queue. A lost order update must release the reserved agent.
export async function search(order, env) {
  const shop = await Restaurant.findById(order.restaurant);
  const filter = {
    _id: order.id,
    status: { $in: waiting },
    'assignment.state': 'SEARCHING',
    'assignment.round': order.assignment.round,
  };
  const agent = await reserve(order, shop, env);
  if (!agent) return exhausted(order, shop, env, filter);
  let saved;
  try {
    saved = await Order.findOneAndUpdate(
      filter,
      {
        $set: {
          'assignment.state': 'OFFERED',
          'assignment.pendingAgent': agent.id,
          'assignment.offerExpiresAt': new Date(Date.now() + env.OFFER_TIMEOUT_SECONDS * 1000),
          'assignment.nextRetryAt': null,
        },
      },
      { new: true },
    );
  } finally {
    if (!saved) await releaseAgent(agent.id, order.id, 'OFFERED');
  }
  if (!saved) return null;
  arm(saved, env);
  const offer = offerView(saved, agent, shop);
  await logAssignment({
    order: saved,
    restaurant: shop,
    agent,
    type: 'OFFERED',
    distanceMeters: offer.distanceMeters,
  });
  emitToRoom('delivery', 'offer:new', { offer });
  publishAgentStatus(agent);
  return saved;
}

// Begin a fresh search after acceptance or an authorized NO_AGENT reassignment.
export async function start(id, env, previous = 'IDLE') {
  const order = await Order.findOneAndUpdate(
    { _id: id, status: { $in: waiting }, 'assignment.state': previous },
    { $set: { assignment: { state: 'SEARCHING', round: 1, declinedAgents: [] } } },
    { new: true },
  );
  if (!order)
    throw new HttpError(409, 'INVALID_TRANSITION', 'Assignment cannot start from this state');
  progress(order);
  const result = await search(order, env);
  if (!result)
    throw new HttpError(409, 'INVALID_TRANSITION', 'Order changed during assignment');
  return result;
}

// Match both the agent and the precise deadline so a late action cannot affect a later round.
export function offerFilter(id, agentId, deadline, timeout = false) {
  const now = new Date();
  return {
    _id: id,
    status: { $in: waiting },
    'assignment.state': 'OFFERED',
    'assignment.pendingAgent': agentId,
    'assignment.offerExpiresAt': {
      $eq: deadline,
      ...(timeout ? { $lte: now } : { $gt: now }),
    },
  };
}
// Move an unanswered or declined offer back to search and skip this agent for the round.
export async function declineOffer(id, agentId, deadline, reason, env) {
  const timeout = reason === 'TIMEOUT';
  const order = await Order.findOneAndUpdate(
    offerFilter(id, agentId, deadline, timeout),
    {
      $set: {
        'assignment.state': 'SEARCHING',
        'assignment.pendingAgent': null,
        'assignment.offerExpiresAt': null,
      },
      $addToSet: { 'assignment.declinedAgents': agentId },
    },
    { new: true },
  );
  if (!order) {
    if (timeout) return null;
    throw offerExpired();
  }
  clearTimer(id);
  const agent = await releaseAgent(agentId, id, 'OFFERED');
  const restaurant = await Restaurant.findById(order.restaurant);
  await logAssignment({ order, restaurant, agent, type: reason });
  expired(order, agentId, reason);
  progress(order);
  const result = await search(order, env);
  if (!result)
    throw new HttpError(409, 'INVALID_TRANSITION', 'Order changed during assignment');
  return result;
}

// Resume a specific saved deadline after rechecking it under the order queue.
export function resume(order, env) {
  // Ignore replaced timers and retries that have already been handled.
  async function run() {
    const { state, pendingAgent, offerExpiresAt, nextRetryAt } = order.assignment;
    if (state === 'OFFERED')
      return declineOffer(order.id, pendingAgent, offerExpiresAt, 'TIMEOUT', env);
    const current = await Order.findOne({
      _id: order.id,
      status: { $in: waiting },
      'assignment.state': 'SEARCHING',
      'assignment.nextRetryAt': nextRetryAt ?? null,
    });
    if (!current) return;
    if (current.assignment.nextRetryAt > Date.now()) return arm(current, env);
    return search(current, env);
  }
  return withOrder(order.id, run);
}
// Schedule exactly one callback for an offer or delayed retry.
export function arm(order, env) {
  const { state, offerExpiresAt, nextRetryAt } = order.assignment;
  schedule(
    order.id,
    state === 'OFFERED' ? offerExpiresAt : nextRetryAt,
    resume.bind(null, order, env),
  );
}
