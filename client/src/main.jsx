import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Component, lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { PageLoading } from './components/PageState.jsx';
import { Shell } from './components/Shell.jsx';
import { AuthProvider, useAuth } from './lib/auth.jsx';
import './index.css';

const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const Landing = page(() => import('./pages/Landing.jsx'), 'Landing');
const AuthPage = page(() => import('./pages/AuthPage.jsx'), 'AuthPage');
const FeedPage = page(() => import('./pages/FeedPage.jsx'), 'FeedPage');
const ExplorerPage = page(() => import('./pages/ExplorerPage.jsx'), 'ExplorerPage');
const ComparePage = page(() => import('./pages/ComparePage.jsx'), 'ComparePage');
const ActivityPage = page(() => import('./pages/ActivityPage.jsx'), 'ActivityPage');
const AddPage = page(() => import('./pages/AddPage.jsx'), 'AddPage');
const RecordPage = page(() => import('./pages/RecordPage.jsx'), 'RecordPage');
const AccountPage = page(() => import('./pages/AccountPage.jsx'), 'AccountPage');
const CreditsPage = page(() => import('./pages/CreditsPage.jsx'), 'CreditsPage');
const CompanionSettingsPage = page(() => import('./pages/CompanionSettingsPage.jsx'), 'CompanionSettingsPage');
const DesignNotesPage = page(() => import('./pages/DesignNotesPage.jsx'), 'DesignNotesPage');
const NotFoundPage = page(() => import('./pages/NotFoundPage.jsx'), 'NotFoundPage');

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: (count, err) => count < 1 && !(err.status >= 400 && err.status < 500) } },
});

/** If one page fails, the rest of Kadam keeps working. */
class Guard extends Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidUpdate(prev) { if (this.state.failed && prev.path !== this.props.path) this.setState({ failed: false }); }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="mx-auto max-w-3xl px-4 py-20" role="alert"><h1 className="text-3xl wide">This page stopped working</h1><p className="mb-6 mt-3 text-lg">Your saved activities are safe. Reload to try again.</p><button className="btn-primary" onClick={() => window.location.reload()}>Reload the page</button></div>;
  }
}
function PageGuard({ children }) {
  return <Guard path={useLocation().pathname}>{children}</Guard>;
}

function Protected() {
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  if (status === 'loading') return <PageLoading />;
  // The address is kept, so logging in returns to the page that was asked for.
  if (status === 'out') return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  return <Outlet />;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <AuthProvider>
          <Shell>
            <PageGuard><Suspense fallback={<PageLoading />}>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<AuthPage key="login" mode="login" />} />
                <Route path="/signup" element={<AuthPage key="signup" mode="signup" />} />
                <Route path="/credits" element={<CreditsPage />} />
                <Route path="/design" element={<DesignNotesPage />} />
                <Route element={<Protected />}>
                  <Route path="/feed" element={<FeedPage />} />
                  <Route path="/activities" element={<ExplorerPage />} />
                  <Route path="/activities/compare" element={<ComparePage />} />
                  <Route path="/activities/:id" element={<ActivityPage />} />
                  <Route path="/record" element={<RecordPage />} />
                  <Route path="/account" element={<AccountPage />} />
                  <Route path="/add" element={<AddPage />} />
                  <Route path="/companion/settings" element={<CompanionSettingsPage />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense></PageGuard>
          </Shell>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
