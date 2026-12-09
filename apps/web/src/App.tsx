import { ReactFlowProvider } from '@xyflow/react';

import { AuthGuard } from './components/auth/AuthGuard';
import { LoginPage } from './components/auth/LoginPage';
import { ModeGate } from './components/code-canvas/ModeGate';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';

export const App = () => {
  return (
    <ErrorBoundary label="FlowCode">
      <ModeGate
        // Local mode has no accounts: the pipeline canvas opens without a login there.
        pipelineCanvas={
          <ReactFlowProvider>
            <AppShell />
          </ReactFlowProvider>
        }
      >
        <AuthGuard fallback={<LoginPage />}>
          <ReactFlowProvider>
            <AppShell />
          </ReactFlowProvider>
        </AuthGuard>
      </ModeGate>
    </ErrorBoundary>
  );
};
