// Filter restaurants, manage suspensions and recover unassigned orders.
import { useState } from 'react';
import { api } from '../../api/client.js';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useAction } from '../../hooks/useAction.js';
import { useSocketEvent } from '../../hooks/useSocketEvent.js';
import { get, Pending, Pager } from '../user/shared.jsx';
import { Summary } from '../user/Orders.jsx';
import { statuses } from '../owner/Queue.jsx';
export const colors = {
  UNCLAIMED: '#777777',
  PENDING_CLAIM: '#f5cb27',
  APPROVED: '#236cd8',
  ACTIVE: '#d62d28',
  SUSPENDED: '#151515',
};
// Convert a status into a readable select option.
function option(status) {
  return (
    <option key={status} value={status}>
      {status.replaceAll('_', ' ')}
    </option>
  );
}
// Show a paginated list of restaurants or a filtered order queue.
export function Lists({ orders = false }) {
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('');
  const request = useSnapshot(
    (orders ? '/admin/orders' : '/admin/restaurants') + '?page=' + page + '&' + filter,
    get,
  );
  const { busy, run } = useAction(request.retry);
  // Read changed rows when an event lacks the full record needed by the table.
  function restaurantChanged() {
    if (!orders) request.retry();
  }
  // Refresh the current assignment page when the admin receives search progress.
  function assigned() {
    if (orders) request.retry();
  }
  useSocketEvent('restaurant:live', restaurantChanged);
  useSocketEvent('restaurant:hidden', restaurantChanged);
  useSocketEvent('order:assignment-state', assigned);
  useSocketEvent('assignment:log', assigned);
  // Submit filters together, removing blank status values.
  function search(e) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const params = new URLSearchParams();
    for (const [key, value] of fields) if (value.trim()) params.set(key, value.trim());
    setFilter(params.toString());
    setPage(1);
    request.retry();
  }
  // Allow suspension only after ownership approval.
  function restaurant(r) {
    const suspended = r.status === 'SUSPENDED';
    const action = suspended ? 'unsuspend' : 'suspend';
    // Apply the chosen transition to this restaurant.
    function toggle() {
      void run(
        api.post.bind(api, '/admin/restaurants/' + r.id + '/' + action, {}),
        'Restaurant updated',
      );
    }
    return (
      <tr key={r.id}>
        <td>
          <strong>{r.name}</strong>
        </td>
        <td>{r.status.replaceAll('_', ' ')}</td>
        <td>{r.isOpen ? 'Open' : 'Closed'}</td>
        <td>
          {['APPROVED', 'ACTIVE', 'SUSPENDED'].includes(r.status) && (
            <button disabled={busy} onClick={toggle}>
              {suspended ? 'Unsuspend' : 'Suspend'}
            </button>
          )}
        </td>
      </tr>
    );
  }
  // Restart assignment for eligible orders only.
  function order(row) {
    // Ask the server to recheck assignment eligibility.
    function retry() {
      void run(
        api.post.bind(api, '/admin/orders/' + row.id + '/reassign', {}),
        'Assignment restarted',
      );
    }
    return (
      <article className="panel stack" key={row.id}>
        <Summary order={row} />
        <p>
          {row.customerName} · {row.addressText} {row.addressNote}
        </p>
        <strong>
          {row.assignment.state.replaceAll('_', ' ')} {row.assignment.assignedAgent?.code}
        </strong>
        {row.assignment.state === 'NO_AGENT' &&
          ['ACCEPTED', 'PREPARING', 'READY'].includes(row.status) && (
            <button disabled={busy} onClick={retry}>
              Reassign
            </button>
          )}
      </article>
    );
  }
  const result = request.data;
  return (
    <>
      <form className="panel filters" onSubmit={search}>
        {!orders && (
          <label>
            Restaurant name
            <input name="q" maxLength={200} />
          </label>
        )}
        <label>
          Status
          <select name="status">
            <option value="">All statuses</option>
            {(orders ? statuses : Object.keys(colors)).map(option)}
          </select>
        </label>
        <button className="action">Apply filters</button>
      </form>
      {!result ? (
        <Pending request={request} />
      ) : (
        <>
          {!result.data.length ? (
            <p>No matching results.</p>
          ) : orders ? (
            <div className="cards">{result.data.map(order)}</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Restaurant</th>
                    <th>Status</th>
                    <th>Service</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>{result.data.map(restaurant)}</tbody>
              </table>
            </div>
          )}
          <Pager meta={result.meta} change={setPage} />
        </>
      )}
    </>
  );
}
