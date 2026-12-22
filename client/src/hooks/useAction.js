// Share button busy states and safe API feedback across role pages.
import { useState, useRef } from 'react';
import { useToast } from '../components/Toast.jsx';

// Run a single write at a time and refresh the current view on success or conflict.
export function useAction(reload) {
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const toast = useToast();
  // Accept a request factory so duplicate clicks never start a second request.
  async function run(request, message) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      const result = await request();
      if (message) toast(message);
      reload?.();
      return { result };
    } catch (error) {
      toast(error.message, true);
      if (error.status === 409) reload?.();
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { busy, run };
}
