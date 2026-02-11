import { ReactFlowProvider } from '@xyflow/react';

import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';

export const App = () => {
  return (
    <ErrorBoundary label="FlowCode">
      <ReactFlowProvider>
        <AppShell />
      </ReactFlowProvider>
    </ErrorBoundary>
  );
};
