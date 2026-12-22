// Small original line icons for form fields and navigation.
const paths = {
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  eye: 'M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  hidden: 'M3 3l18 18 M9 5q7-2 13 7l-3 4 M6 6l-4 6q6 9 14 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  shop: 'M3 10l2-6h14l2 6Q18 14 15 10Q12 14 9 10Q6 14 3 10 M5 12v8h14v-8 M10 20v-5h4v5',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
  search: 'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0 M15 15l6 6',
  phone: 'M5 3h4l2 5-3 2q2 4 6 6l2-3 5 2v4q-1 4-8 1Q4 16 3 7Q2 3 5 3Z',
  close: 'M5 5l14 14M19 5L5 19',
  check: 'M4 12l5 5L20 6',
};
// Render a decorative icon next to text or an accessible button label.
export function Icon({ name }) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
// Show a moving serving dome beside the application name.
export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 48 40" aria-hidden="true">
        <path fill="currentColor" d="M9 29a18 18 0 0 1 36 0ZM5 32h42l-4 5H8Z" />
        <path
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          d="M27 12V7m-3 0h6M4 16h8M2 23h5"
        />
        <path
          fill="none"
          stroke="white"
          strokeLinecap="round"
          strokeWidth="2.4"
          d="M17 24q1-4 6-6"
        />
      </svg>
      Food<span>Delivery</span>
    </span>
  );
}
