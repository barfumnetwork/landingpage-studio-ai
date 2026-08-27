import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { ProjectScreen } from './screens/ProjectScreen';
import { SiteViewScreen } from './screens/SiteViewScreen';
import { AppShell } from './shell/AppShell';

const OlfazetaExperience = lazy(() =>
  import('../experiences/olfazeta/OlfazetaExperience').then((m) => ({
    default: m.OlfazetaExperience,
  })),
);

export function AppRouter() {
  return (
    <Routes>
      {/* Standalone immersive experience — no app chrome. */}
      <Route
        path="/olfazeta"
        element={
          <Suspense fallback={null}>
            <OlfazetaExperience />
          </Suspense>
        }
      />
      <Route element={<AppShell />}>
        <Route path="/" element={<WelcomeScreen />} />
        <Route path="/project/:projectId" element={<ProjectScreen />} />
        <Route path="/project/:projectId/view/:conceptId" element={<SiteViewScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
