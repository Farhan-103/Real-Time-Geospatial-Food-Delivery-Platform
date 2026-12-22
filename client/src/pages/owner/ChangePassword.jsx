// Keep newly approved owners here until they replace the temporary password.
import { Field, Form, checkPassword } from '../../components/Form.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../components/Toast.jsx';
// Compare the new passwords locally and send only the server's two fields.
export function ChangePassword() {
  const { changePassword, logout } = useAuth();
  const show = useToast();
  // Require a new permanent password and verify its confirmation.
  async function change({ currentPassword, newPassword, confirm }) {
    checkPassword(newPassword);
    if (currentPassword === newPassword) throw new Error('Choose a different password.');
    if (newPassword !== confirm) throw new Error('The new passwords do not match.');
    await changePassword({ currentPassword, newPassword });
    show('Password updated.');
  }
  return (
    <>
      <h1>Set your password</h1>
      <p className="subtitle">Replace your temporary password to access your restaurant.</p>
      <Form action={change} submit="Save password">
        <Field
          name="currentPassword"
          label="Temporary password"
          type="password"
          icon="lock"
          autoComplete="current-password"
        />
        <Field
          name="newPassword"
          label="New password"
          type="password"
          icon="lock"
          autoComplete="new-password"
          hint="At least 8 characters with a letter and a number."
        />
        <Field
          name="confirm"
          label="Confirm new password"
          type="password"
          icon="lock"
          autoComplete="new-password"
        />
      </Form>
      <p className="alternate">
        <button className="link" onClick={logout}>
          Sign out
        </button>
      </p>
    </>
  );
}
