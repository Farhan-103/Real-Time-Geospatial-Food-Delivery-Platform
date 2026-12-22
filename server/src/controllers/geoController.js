// Connect explicit place searches to the shared Nominatim service.
// Return up to five matching places for the checked query.
export async function search(req, res) {
  res.json({ data: await req.app.locals.nominatim.search(req.input.q) });
}
