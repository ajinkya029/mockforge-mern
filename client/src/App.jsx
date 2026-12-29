import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, Shell } from './components/Shell';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ProjectLayout from './pages/ProjectLayout';
import EndpointsTab from './pages/EndpointsTab';
import EndpointEditor from './pages/EndpointEditor';
import LiveLogs from './pages/LiveLogs';
import DriftCenter from './pages/DriftCenter';
import SettingsTab from './pages/SettingsTab';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />

      <Route
        element={
          <RequireAuth>
            <Shell />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:id" element={<ProjectLayout />}>
          <Route index element={<EndpointsTab />} />
          <Route path="endpoints/:eid" element={<EndpointEditor />} />
          <Route path="live" element={<LiveLogs />} />
          <Route path="drift" element={<DriftCenter />} />
          <Route path="settings" element={<SettingsTab />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
