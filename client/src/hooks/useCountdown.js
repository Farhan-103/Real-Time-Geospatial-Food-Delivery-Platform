// Count down to an absolute server deadline without querying the server.
import { useEffect, useState } from 'react';
const second = 1000;
// Return whole seconds remaining and stop ticking when the deadline passes.
export function useCountdown(expiresAt) {
  const end = Date.parse(expiresAt);
  const [now, setNow] = useState(Date.now);
  // Measure actual time so background tabs do not accumulate missed ticks.
  function start() {
    let timer;
    // Schedule the next change only while the deadline is in the future.
    function tick() {
      const time = Date.now();
      setNow(time);
      if (time < end) timer = setTimeout(tick, (end - time) % second || second);
    }
    tick();
    // Cancel the most recent timeout on unmount or deadline change.
    return function stop() {
      clearTimeout(timer);
    };
  }
  useEffect(start, [end]);
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / second)) : 0;
}
