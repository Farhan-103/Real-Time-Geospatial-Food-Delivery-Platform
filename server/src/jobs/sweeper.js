// Cancel unanswered orders and catch missed assignment deadlines on the server interval.
import { hasTimer } from './timers.js';
import { resume } from '../services/assignmentService.js';
import { waiting } from '../services/deliveryViews.js';
import { Order } from '../models/Order.js';
import { expireOrder } from '../services/orderTransitions.js';

// Process overdue work and return the number of placed orders actually cancelled.
export async function sweep(env, now = Date.now()) {
  const cutoff = new Date(now - env.ORDER_ACCEPT_TIMEOUT_MINUTES * 60000);
  const stale = Order.find({ status: 'PLACED', createdAt: { $lte: cutoff } })
    .select('_id')
    .cursor();
  let count = 0;
  for await (const order of stale) if (await expireOrder(order.id, cutoff)) count++;
  // Skip live timers. The order queue and saved deadline handle races with a firing callback.
  const due = Order.find({
    status: { $in: waiting },
    $or: [
      { 'assignment.state': 'OFFERED', 'assignment.offerExpiresAt': { $lte: new Date(now) } },
      { 'assignment.state': 'SEARCHING', 'assignment.nextRetryAt': { $lte: new Date(now) } },
      { 'assignment.state': 'SEARCHING', 'assignment.nextRetryAt': null },
    ],
  }).cursor();
  for await (const order of due) if (!hasTimer(order.id)) await resume(order, env);
  return count;
}
// Prevent overlapping passes and release the timer when the HTTP server closes.
export function startSweeper(http, env) {
  let running = false;
  // Leave failed records for the next pass without printing private database details.
  async function tick() {
    if (running) return;
    running = true;
    try {
      await sweep(env);
    } catch {
      console.error('Order sweep failed. Will retry.');
    } finally {
      running = false;
    }
  }
  const timer = setInterval(tick, env.SWEEP_INTERVAL_SECONDS * 1000);
  timer.unref();
  http.once('close', clearInterval.bind(null, timer));
}
