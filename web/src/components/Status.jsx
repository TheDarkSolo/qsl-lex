export function Loading({ label = 'Loading data' }) {
  return (
    <p className="status" role="status">
      {label}…
    </p>
  );
}

export function LoadError({ error, onRetry }) {
  return (
    <div className="status" role="alert">
      <p>{error?.message ?? 'Something went wrong.'}</p>
      {onRetry && (
        <button
          type="button"
          className="button"
          onClick={(event) => {
            // This button goes away while loading, so the focus moves to the content around it.
            event.currentTarget.closest('[tabindex="-1"]')?.focus({ preventScroll: true });
            onRetry();
          }}
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ children }) {
  return <p className="status">{children}</p>;
}
