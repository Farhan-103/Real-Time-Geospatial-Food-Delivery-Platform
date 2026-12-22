// Submit restaurant filters as one paginated search around the saved address.
import { Link, useSearchParams } from 'react-router';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { get, card, Pager, Pending } from './shared.jsx';
const cuisines = [
  'Indian',
  'Chinese',
  'Italian',
  'Pizza',
  'Burger',
  'Cafe',
  'Biryani',
  'South Indian',
  'Dessert',
];

// Preserve the selected filters in history when returning from a menu.
export function Search() {
  const [params, setParams] = useSearchParams();
  const request = useSnapshot('/restaurants?' + params, get);
  const selected = (params.get('cuisine') || '').split(',');
  const custom = [];
  for (const label of selected) if (!cuisines.includes(label)) custom.push(label);
  // Allow several cuisine choices at the same time.
  function choice(name) {
    return (
      <label key={name}>
        <input
          type="checkbox"
          name="cuisine"
          defaultChecked={selected.includes(name)}
          value={name}
        />
        {name}
      </label>
    );
  }
  // Drop unused numeric filters rather than converting empty fields to zero.
  function apply(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const next = new URLSearchParams();
    const labels = form.getAll('cuisine');
    for (const name of form.get('other').split(',')) if (name.trim()) labels.push(name.trim());
    if (labels.length) next.set('cuisine', labels.join(','));
    for (const key of ['q', 'minRating', 'maxPrice', 'maxTime', 'sort'])
      if (form.get(key).trim()) next.set(key, form.get(key).trim());
    setParams(next);
  }
  // Preserve filters when moving between pages.
  function change(page) {
    const next = new URLSearchParams(params);
    next.set('page', page);
    setParams(next);
  }
  // Clear the query and restore distance sorting.
  function reset() {
    setParams({});
  }
  const results = request.data;
  return (
    <>
      <h1>Find restaurants</h1>
      <form className="panel stack" key={params.toString()} onSubmit={apply}>
        <div className="filters">
          <label>
            Restaurant name
            <input name="q" maxLength={200} defaultValue={params.get('q') || ''} />
          </label>
          <label>
            Min rating
            <input
              name="minRating"
              type="number"
              min="0"
              max="5"
              step="0.1"
              defaultValue={params.get('minRating') || ''}
            />
          </label>
          <label>
            Max price for two
            <input
              name="maxPrice"
              type="number"
              min="0"
              step="0.01"
              defaultValue={params.get('maxPrice') || ''}
            />
          </label>
          <label>
            Max minutes
            <input
              name="maxTime"
              type="number"
              min="0"
              defaultValue={params.get('maxTime') || ''}
            />
          </label>
          <label>
            Sort by
            <select name="sort" defaultValue={params.get('sort') || 'distance'}>
              <option value="distance">Distance</option>
              <option value="rating">Rating</option>
              <option value="time">Delivery time</option>
              <option value="price">Price</option>
            </select>
          </label>
        </div>
        <fieldset>
          <legend>Cuisines</legend>
          <div className="choices">{cuisines.map(choice)}</div>
        </fieldset>
        <div className="filters">
          <label>
            Other cuisines
            <input
              name="other"
              placeholder="Comma separated"
              defaultValue={custom.join(', ')}
            />
          </label>
          <button className="action">Search</button>
          <button type="button" onClick={reset}>
            Reset filters
          </button>
        </div>
      </form>
      {request.error?.code === 'LOCATION_REQUIRED' ? (
        <Link to="/">Set your delivery location first →</Link>
      ) : !results ? (
        <Pending request={request} />
      ) : (
        <>
          {results.data.length ? (
            <div className="cards">{results.data.map(card)}</div>
          ) : (
            <p>No nearby restaurants match. Try fewer filters.</p>
          )}
          <Pager meta={results.meta} change={change} />
        </>
      )}
    </>
  );
}
