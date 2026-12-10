import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

/** The count changes at once and goes back if the request fails. */
export function KudosButton({ activity }) {
  const queries = useQueryClient();
  const [state, setState] = useState({ given: activity.kudosGiven, count: activity.kudosCount });
  useEffect(() => setState({ given: activity.kudosGiven, count: activity.kudosCount }), [activity.kudosGiven, activity.kudosCount]);
  const toggle = useMutation({
    mutationFn: (give) => api(`/activities/${activity.id}/kudos`, { method: give ? 'PUT' : 'DELETE' }),
    onMutate: (give) => { const before = state; setState({ given: give, count: state.count + (give ? 1 : -1) }); return before; },
    onError: (err, give, before) => setState(before),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['activity', activity.id], refetchType: 'none' }),
  });
  return (
    <button className="chip" aria-pressed={state.given} disabled={toggle.isPending} onClick={() => toggle.mutate(!state.given)}>
      <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true"><path d="M6 9l3-7c1.5 0 2.5 1 2.2 2.6L10.7 7H16a1.6 1.6 0 0 1 1.6 2l-1.5 6.5A2 2 0 0 1 14.2 17H6zM2 9h2.5v8H2z" fill="currentColor" /></svg>
      {state.given ? 'Kudos given' : 'Give kudos'} <span className="tnum">{state.count}</span>
    </button>
  );
}
