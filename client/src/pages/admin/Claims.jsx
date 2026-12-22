// Review pending ownership claims and disclose new credentials once in a modal.
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client.js';
import { useAction } from '../../hooks/useAction.js';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useSocketEvent } from '../../hooks/useSocketEvent.js';
import { get, Pending, Pager } from '../user/shared.jsx';

// Hold the one-time response only until the admin dismisses this dialog.
export function PasswordDialog({ account, dismiss }) {
  const ref = useRef(null);
  const [notice, setNotice] = useState('');
  // A native modal traps keyboard focus and supports Escape.
  function open() {
    ref.current.showModal();
  }
  useEffect(open, []);
  // Copy only on explicit request and show a safe confirmation.
  async function copy() {
    try {
      await navigator.clipboard.writeText(account.tempPassword);
      setNotice('Copied');
    } catch {
      setNotice('Select the password and copy it manually.');
    }
  }
  return (
    <dialog ref={ref} onCancel={dismiss} aria-labelledby="credential-heading">
      <section className="stack">
        <h2 id="credential-heading">Owner account created</h2>
        <strong>{account.owner.email}</strong>
        <p>
          This temporary password will not be shown again. Share it securely with the verified
          owner before closing.
        </p>
        <output className="one-time">{account.tempPassword}</output>
        <span role="status">{notice}</span>
        <div className="row">
          <button className="action" onClick={copy}>
            Copy
          </button>
          <button onClick={dismiss}>Close</button>
        </div>
      </section>
    </dialog>
  );
}
// Keep the pending queue current and never include credentials in the list or a toast.
export function Claims({ setReviewing }) {
  const [page, setPage] = useState(1);
  const [account, setAccount] = useState(null);
  const request = useSnapshot('/admin/claims?status=PENDING&page=' + page, get);
  const { busy, run } = useAction(request.retry);
  useSocketEvent('claim:new', request.retry);
  // Forget the temporary password as soon as the dialog closes.
  function dismiss() {
    setAccount(null);
  }
  // Review a single verified request using the claim id.
  function row(claim) {
    // Keep the result of approval only for immediate display.
    async function decide(action) {
      if (action === 'reject' && !window.confirm('Reject this ownership claim?')) return;
      // Keep this tab mounted until the one-time result has arrived.
      setReviewing(true);
      const response = await run(
        api.post.bind(api, '/admin/claims/' + claim.id + '/' + action, {}),
        action === 'reject' ? 'Claim rejected' : null,
      );
      setReviewing(false);
      if (response && action === 'approve') setAccount(response.result);
    }
    return (
      <article key={claim.id} className="panel stack">
        <h2>{claim.restaurant.name}</h2>
        <strong>{claim.ownerName}</strong>
        <p>
          {claim.ownerEmail} · {claim.phone}
        </p>
        {claim.note && <p>{claim.note}</p>}
        <div className="choices">
          <button
            className="action"
            disabled={busy || !!account}
            onClick={decide.bind(null, 'approve')}
          >
            Approve
          </button>
          <button disabled={busy || !!account} onClick={decide.bind(null, 'reject')}>
            Reject
          </button>
        </div>
      </article>
    );
  }
  const result = request.data;
  return (
    <>
      <h2>Pending claims</h2>
      {!result ? (
        <Pending request={request} />
      ) : (
        <>
          {result.data.length ? (
            <div className="cards">{result.data.map(row)}</div>
          ) : (
            <p>No pending claims.</p>
          )}
          <Pager meta={result.meta} change={setPage} />
        </>
      )}
      {account && <PasswordDialog account={account} dismiss={dismiss} />}
    </>
  );
}
