import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Homepage from './pages/Homepage';
import Dashboard from './pages/Dashboard';
import JobsHome from './pages/JobsHome';
import PDFUpload from './pages/PDFUpload';
import Saved from './pages/Saved';
import Profile from './pages/Profile';
import JobDetail from './pages/JobDetail';

function App() {
  return (
    <BrowserRouter>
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
        <Route
          path="/forgot-password"
          element={<Navigate to="/dashboard" replace />}
        />
        <Route
          path="/reset-password"
          element={<Navigate to="/dashboard" replace />}
        />
        <Route path="/auth" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
