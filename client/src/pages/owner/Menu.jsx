// Maintain the current restaurant's dishes and generate a local demo menu.
import { useState } from 'react';
import { api } from '../../api/client.js';
import { useSnapshot } from '../../hooks/useSnapshot.js';
import { useAction } from '../../hooks/useAction.js';
import { Pending, get, money } from '../user/shared.jsx';
const path = '/owner/menu';
// Edit an existing dish or create a new one with numeric prices and boolean flags.
function Editor({ item, run, busy, reset }) {
  // Submit only editable menu fields and clear the form on success.
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = form.elements;
    const body = {
      name: f.dish.value.trim(),
      category: f.category.value,
      price: f.price.valueAsNumber,
      description: f.description.value,
      isVeg: f.veg.checked,
      isAvailable: f.available.checked,
    };
    const write = item
      ? api.patch.bind(api, path + '/' + item.id, body)
      : api.post.bind(api, path, body);
    if (await run(write, 'Dish saved')) {
      form.reset();
      reset();
    }
  }
  return (
    <form className="panel stack" onSubmit={save}>
      <h2>{item ? 'Edit dish' : 'New dish'}</h2>
      <div className="filters">
        <label>
          Dish name
          <input name="dish" required maxLength={120} defaultValue={item?.name} />
        </label>
        <label>
          Category
          <input name="category" maxLength={60} defaultValue={item?.category} />
        </label>
        <label>
          Price
          <input
            required
            type="number"
            min="0"
            step="0.01"
            name="price"
            defaultValue={item?.price}
          />
        </label>
      </div>
      <label>
        Description
        <textarea name="description" maxLength={500} defaultValue={item?.description} />
      </label>
      <div className="choices">
        <label>
          <input type="checkbox" name="veg" defaultChecked={item?.isVeg} />
          Vegetarian
        </label>
        <label>
          <input type="checkbox" name="available" defaultChecked={item?.isAvailable ?? true} />
          Available
        </label>
        <button className="action" disabled={busy}>
          {item ? 'Save changes' : 'Add dish'}
        </button>
        {item && (
          <button type="button" disabled={busy} onClick={reset}>
            Cancel edit
          </button>
        )}
      </div>
    </form>
  );
}
// Show every dish including hidden items and allow changes by id.
export default function Menu() {
  const request = useSnapshot(path, get);
  const { busy, run } = useAction(request.retry);
  const [item, setItem] = useState(null);
  // Return to adding a dish.
  function reset() {
    setItem(null);
  }
  // Have the server select a generated template for the saved cuisines.
  function sample() {
    void run(api.post.bind(api, path + '/sample', {}), 'Sample menu added');
  }
  // Scope row changes to this particular dish.
  function row(dish) {
    const url = path + '/' + dish.id;
    // Fill the editor with this dish.
    function edit() {
      setItem(dish);
    }
    // Hide or restore this dish.
    async function toggle() {
      if (
        await run(
          api.patch.bind(api, url, { isAvailable: !dish.isAvailable }),
          'Availability updated',
        )
      )
        if (item?.id === dish.id) reset();
    }
    // Confirm removal before permanently deleting a dish.
    async function remove() {
      if (
        window.confirm('Delete ' + dish.name + ' from your menu?') &&
        (await run(api.delete.bind(api, url), 'Dish deleted')) &&
        item?.id === dish.id
      )
        reset();
    }
    return (
      <tr key={dish.id}>
        <td>
          <strong>{dish.name}</strong>
          {dish.isVeg && ' · Veg'}
          <p>{dish.category}</p>
        </td>
        <td>{money(dish.price)}</td>
        <td>
          <button disabled={busy} aria-pressed={dish.isAvailable} onClick={toggle}>
            {dish.isAvailable ? 'Available' : 'Unavailable'}
          </button>
        </td>
        <td>
          <div className="choices">
            <button disabled={busy} onClick={edit}>
              Edit
            </button>
            <button disabled={busy} onClick={remove}>
              Delete
            </button>
          </div>
        </td>
      </tr>
    );
  }
  return (
    <>
      <div className="row">
        <h1>Menu</h1>
        <button disabled={busy} onClick={sample}>
          Add sample menu
        </button>
      </div>
      <Editor key={item?.id || 'new'} item={item} run={run} busy={busy} reset={reset} />
      {!request.data ? (
        <Pending request={request} />
      ) : !request.data.length ? (
        <p>No dishes yet. Add one above or start with a sample menu.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Dish</th>
                <th>Price</th>
                <th>Availability</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>{request.data.map(row)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
