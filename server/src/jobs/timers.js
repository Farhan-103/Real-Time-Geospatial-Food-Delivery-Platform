// Keep one assignment deadline per order and serialize changes to that order.
const timers = new Map();
const pending = new Map();

// Queue work for one order without blocking unrelated orders competing for agents.
export function withOrder(id, task) {
  const key = String(id).toLowerCase();
  const work = (pending.get(key) ?? Promise.resolve()).then(task);
  const done = work.then(Boolean, Boolean);
  pending.set(key, done);
  // Only remove the tail if another action has not joined the queue.
  function release() {
    if (pending.get(key) === done) pending.delete(key);
  }
  done.then(release);
  return work;
}
// Report whether an order already has an expiry or retry callback.
export function hasTimer(id) {
  return timers.has(String(id));
}
// Cancel an existing deadline before replacing or finishing an assignment.
export function clearTimer(id) {
  const key = String(id);
  clearTimeout(timers.get(key));
  timers.delete(key);
}
// Run a callback after the stored date and leave failed work for the sweeper.
export function schedule(id, date, callback) {
  const key = String(id);
  clearTimer(key);
  // Recheck the clock in case of an early wakeup or a very long delay.
  async function wake() {
    if (timers.get(key) !== timer) return;
    if (date.getTime() > Date.now()) return schedule(key, date, callback);
    timers.delete(key);
    try {
      await callback();
    } catch {
      console.error('Assignment timer failed. The sweeper will retry.');
    }
  }
  const timer = setTimeout(
    wake,
    Math.min(2147483647, Math.max(0, date.getTime() - Date.now())),
  );
  timer.unref();
  timers.set(key, timer);
}
// Drop all local deadlines on server shutdown or before startup recovery.
export function clearTimers() {
  for (const key of timers.keys()) clearTimer(key);
}
