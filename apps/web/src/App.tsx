import { ReactFlowProvider } from '@xyflow/react';

import { AuthGuard } from './components/auth/AuthGuard';
import { LoginPage } from './components/auth/LoginPage';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';

export const App = () => {
  return (
    <ErrorBoundary label="FlowCode">
      <AuthGuard fallback={<LoginPage />}>
        <ReactFlowProvider>
          <AppShell />
        </ReactFlowProvider>
      </AuthGuard>
    </ErrorBoundary>
  );
};
