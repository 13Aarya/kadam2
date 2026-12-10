import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './auth.jsx';

/** Logs in to the sample account that the server creates on its first start. */
export function useDemo() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async () => {
    setBusy(true);
    setError('');
    try {
      const session = await api('/auth/login', { method: 'POST', body: { email: 'demo@kadam.app', password: 'kadam-demo-1' } });
      signIn(session);
      navigate('/feed');
    } catch (err) {
      setError(err.code === 'INVALID_CREDENTIALS' ? 'The demo account is missing. Run "npm run seed" to create it.' : err.message);
      setBusy(false);
    }
  };
  return { start, busy, error };
}
