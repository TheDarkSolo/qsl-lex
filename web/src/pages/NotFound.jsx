import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <main className="page">
      <header className="page-head">
        <h1>Page not found</h1>
        <p>
          There is no page at this address. Go to the <Link to="/">home page</Link> or pick a page from the menu.
        </p>
      </header>
    </main>
  );
}
