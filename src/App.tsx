import { Center, Loader } from '@mantine/core';
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import { RequireAuth, RequireRole } from './auth/guards';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { MapPage } from './pages/MapPage';
import { ShuttlePage } from './pages/ShuttlePage';
import { NotFoundPage } from './pages/StatusPages';

// Role-specific pages (the dashboard pulls in the chart library) load on demand.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));

const pageLoader = (
  <Center py="xl">
    <Loader aria-label="Loading page" />
  </Center>
);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/map" replace />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/shuttle" element={<ShuttlePage />} />
        <Route
          path="/dashboard"
          element={
            <RequireRole roles={['auditor', 'admin']}>
              <Suspense fallback={pageLoader}>
                <DashboardPage />
              </Suspense>
            </RequireRole>
          }
        />
        <Route
          path="/users"
          element={
            <RequireRole roles={['admin']}>
              <Suspense fallback={pageLoader}>
                <UsersPage />
              </Suspense>
            </RequireRole>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
