import { useEffect, useState } from 'react';

/** Same loading behaviour everywhere: outlines at once, an explanation after 8 seconds. */
export function PageLoading({ onRetry, rows = 3 }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-8" role="status" aria-live="polite">
      <span className="sr-only">Loading</span>
      {slow && (
        <p className="panel p-4">
          This is taking longer than usual.{' '}
          <button className="link" onClick={onRetry ?? (() => window.location.reload())}>Try again</button>
        </p>
      )}
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-lg bg-[#dfe8eb]" />)}
    </div>
  );
}

export function Problem({ error, onRetry }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8" role="alert">
      <div className="panel border-l-4 border-laterite p-5">
        <p className="font-semibold">{error.message}</p>
        {onRetry && error.status !== 404 && <button className="btn-quiet mt-3" onClick={onRetry}>Try again</button>}
      </div>
    </div>
  );
}

/** Wraps a React Query result. */
export function PageState({ query, rows, children }) {
  if (query.isPending) return <PageLoading onRetry={query.refetch} rows={rows} />;
  if (query.isError && !query.data) return <Problem error={query.error} onRetry={query.refetch} />;
  return children(query.data);
}
