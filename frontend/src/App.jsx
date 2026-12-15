import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Homepage from './pages/Homepage';
import Dashboard from './pages/Dashboard';
import JobsHome from './pages/JobsHome';
import PDFUpload from './pages/PDFUpload';
import Saved from './pages/Saved';
import Profile from './pages/Profile';
import JobDetail from './pages/JobDetail';

const TITLES = {
  '/': 'Caliber',
  '/jobs': 'Jobs · Caliber',
  '/dashboard': 'Dashboard · Caliber',
  '/upload': 'Resume · Caliber',
  '/saved': 'Saved · Caliber',
  '/profile': 'Profile · Caliber',
};

function RouteTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title =
      TITLES[pathname] || (pathname.startsWith('/jobs/') ? 'Job · Caliber' : 'Caliber');
  }, [pathname]);
  return null;
}

function App() {
  return (
    <BrowserRouter>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[60] focus:bg-sheet focus:text-ink focus:px-4 focus:py-2 focus:rounded-md focus:border focus:border-line focus:font-semibold"
      >
        Skip to content
      </a>
      <RouteTitle />
      <Routes>
        <Route path="/" element={<Homepage />} />
        <Route path="/jobs" element={<JobsHome />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/upload" element={<PDFUpload />} />
        <Route path="/saved" element={<Saved />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/jobs/:id" element={<JobDetail />} />

        {/* Former sign-in pages: single-user app has no accounts. */}
        <Route path="/login" element={<Navigate to="/dashboard" replace />} />
        <Route path="/signup" element={<Navigate to="/dashboard" replace />} />
        <Route path="/forgot-password" element={<Navigate to="/dashboard" replace />} />
        <Route path="/reset-password" element={<Navigate to="/dashboard" replace />} />
        <Route path="/auth" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
