// Allow customers to create a personal account without choosing a privileged role.
import { Link } from 'react-router';
import { useAuth } from '../../hooks/useAuth.js';
import { Field, Form, checkPassword } from '../../components/Form.jsx';
import { useToast } from '../../components/Toast.jsx';
// Validate the new password before sending the registration form.
export function Register() {
  const { signIn } = useAuth();
  const show = useToast();
  // Register only the fields required for a customer account.
  async function register(values) {
    checkPassword(values.password);
    await signIn(values, true);
    show('Your account is ready.');
  }
  return (
    <>
      <h1>Create an account</h1>
      <p className="subtitle">Sign up to order from nearby restaurants.</p>
      <Form submit="Create account" busy="Creating account…" action={register}>
        <Field
          label="Full name"
          name="name"
          icon="user"
          placeholder="Your name"
          minLength={2}
          maxLength={60}
          autoComplete="name"
        />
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
          placeholder="Create a password"
          minLength={8}
          autoComplete="new-password"
          hint="At least 8 characters with a letter and a number."
        />
      </Form>
      <p className="alternate">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </>
  );
}
