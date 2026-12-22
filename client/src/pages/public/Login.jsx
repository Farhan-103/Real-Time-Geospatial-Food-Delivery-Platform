// Sign in all four account types through the same login form.
import { Link } from 'react-router';
import { useAuth } from '../../hooks/useAuth.js';
import { Field, Form } from '../../components/Form.jsx';
import { Icon } from '../../components/Icon.jsx';

// Navigate to the correct workspace after a successful login.
export function Login() {
  const { signIn } = useAuth();
  return (
    <>
      <h1>Welcome back</h1>
      <p className="subtitle">Sign in to your Food Delivery account.</p>
      <Form submit="Sign in" busy="Signing in…" action={signIn}>
        <Field
          label="Email address"
          name="email"
          type="email"
          icon="mail"
          placeholder="you@example.com"
          autoComplete="email"
        />
        <Field
          label="Password"
          name="password"
          type="password"
          icon="lock"
          placeholder="Enter your password"
          autoComplete="current-password"
        />
      </Form>
      <p className="alternate">
        New here? <Link to="/register">Create an account</Link>
      </p>
      <div className="owner-link">
        <Icon name="shop" />
        <span>Restaurant owner?</span> <Link to="/claim">Claim your restaurant</Link>
      </div>
    </>
  );
}
