// Share a short, dismissible notification between form pages and navigation.
import { createContext, useContext, useEffect, useState } from 'react';
import { Icon } from './Icon.jsx';
const Notices = createContext(null);
// Give forms a function to show success or error messages.
export function useToast() {
  return useContext(Notices);
}
// Keep the notification visible across page changes and dismiss it automatically.
export function ToastProvider({ children }) {
  const [notice, setNotice] = useState(null);
  // Queue the most recent message for the live region.
  function show(text, error = false) {
    setNotice({ text, error });
  }
  // Dismiss the active message.
  function dismiss() {
    setNotice(null);
  }
  // Restart the timeout when a new message arrives.
  function expire() {
    if (!notice) return;
    const timer = setTimeout(dismiss, 5000);
    return clearTimeout.bind(null, timer);
  }
  useEffect(expire, [notice]);
  return (
    <Notices.Provider value={show}>
      {children}
      {notice && (
        <div role={notice.error ? 'alert' : 'status'} className="toast">
          {notice.text}
          <button onClick={dismiss} aria-label="Dismiss notification">
            <Icon name="close" />
          </button>
        </div>
      )}
    </Notices.Provider>
  );
}
