// Reconcile persisted reservations and deadlines before the HTTP server starts listening.
import { DeliveryAgent, Order } from '../models/index.js';
import { active, waiting } from '../services/deliveryViews.js';
import { arm, resume, start } from '../services/assignmentService.js';
import { releaseAgent } from '../services/assignmentEvents.js';
import { clearTimers, withOrder } from './timers.js';
import { sweep } from './sweeper.js';

// Complete interrupted acceptance writes or free agents with no matching active order.
async function repairAgents() {
  for await (const agent of DeliveryAgent.find({
    status: { $in: ['BUSY', 'OFFERED'] },
  }).cursor()) {
    const order = await Order.findById(agent.currentOrder);
    const assignment = order?.assignment;
    const offered =
      order &&
      waiting.includes(order.status) &&
      assignment.state === 'OFFERED' &&
      String(assignment.pendingAgent) === agent.id &&
      assignment.offerExpiresAt;
    const busy =
      order &&
      active.includes(order.status) &&
      assignment.state === 'ASSIGNED' &&
      String(assignment.assignedAgent) === agent.id;
    if (!offered && !busy) {
      await releaseAgent(agent.id, agent.currentOrder, agent.status);
      continue;
    }
    // The order is authoritative if the process stopped between the two writes.
    const status = busy ? 'BUSY' : 'OFFERED';
    if (agent.status !== status)
      await DeliveryAgent.updateOne(
        { _id: agent.id, currentOrder: order.id, status: agent.status },
        { $set: { status } },
      );
  }
}
// Restart search if the order references a lost reservation before pickup.
async function restore(order, env) {
  const { state, offerExpiresAt, nextRetryAt, pendingAgent, assignedAgent } = order.assignment;
  if (state === 'IDLE') return withOrder(order.id, start.bind(null, order.id, env));
  if (state === 'ASSIGNED' || state === 'OFFERED') {
    const offered = state === 'OFFERED';
    const valid = await DeliveryAgent.exists({
      _id: offered ? pendingAgent : assignedAgent,
      currentOrder: order.id,
      status: offered ? 'OFFERED' : 'BUSY',
    });
    if (!valid || (offered && !offerExpiresAt)) {
      const reset = await Order.findOneAndUpdate(
        { _id: order.id, status: { $in: waiting }, 'assignment.state': state },
        { $set: { assignment: { state: 'SEARCHING', round: 1, declinedAgents: [] } } },
        { new: true },
      );
      if (reset) await resume(reset, env);
      return;
    }
    if (!offered) return;
  }
  const deadline = state === 'OFFERED' ? offerExpiresAt : nextRetryAt;
  if (deadline && deadline > Date.now()) arm(order, env);
  else await resume(order, env);
}
// Rebuild timers from persistent state and run a final pass for overdue orders.
export async function recover(env) {
  clearTimers();
  await repairAgents();
  for await (const order of Order.find({
    status: { $in: waiting },
    'assignment.state': { $ne: 'NO_AGENT' },
  }).cursor()) {
    await restore(order, env);
  }
  await sweep(env);
}
