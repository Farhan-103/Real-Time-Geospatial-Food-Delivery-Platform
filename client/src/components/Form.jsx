// Accessible labeled fields, password reveal and pending states for the public forms.
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { useToast } from './Toast.jsx';

// Render one field with an optional icon and keyboard-accessible password toggle.
export function Field({ label, name, type = 'text', icon, hint, ...props }) {
  const [shown, setShown] = useState(false);
  const password = type === 'password';
  // Keep the entered value while toggling visibility.
  function toggle() {
    setShown(!shown);
  }
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="control">
        {icon && <Icon name={icon} />}
        <input
          id={name}
          name={name}
          type={shown ? 'text' : type}
          required
          aria-describedby={hint ? name + '-hint' : undefined}
          {...props}
        />
        {password && (
          <button
            type="button"
            className="reveal"
            onClick={toggle}
            aria-label={(shown ? 'Hide ' : 'Show ') + label.toLowerCase()}
          >
            <Icon name={shown ? 'hidden' : 'eye'} />
          </button>
        )}
      </div>
      {hint && <small id={name + '-hint'}>{hint}</small>}
    </div>
  );
}
// Disable repeated submissions and show an inline error plus an accessible toast.
export function Form({ children, submit, action, busy = 'Please wait…', icon = 'arrow' }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const show = useToast();
  // Read only named fields and keep passwords out of component state.
  async function send(event) {
    event.preventDefault();
    if (pending) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setPending(true);
    try {
      await action(values);
    } catch (err) {
      setError(err.message);
      show(err.message, true);
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={send} aria-busy={pending}>
      {children}
      {error && <p className="error">{error}</p>}
      <button className="primary" type="submit" disabled={pending}>
        {pending ? busy : submit}
        {!pending && <Icon name={icon} />}
      </button>
    </form>
  );
}
// Apply the same password rules as the server before registration or rotation.
export function checkPassword(value) {
  if (!/[a-zA-Z]/.test(value) || !/[0-9]/.test(value) || value.length < 8)
    throw new Error('Use at least 8 characters with a letter and a number.');
  if (new TextEncoder().encode(value).length > 72)
    throw new Error('Use a shorter password of up to 72 bytes.');
}
