import { ReactFlowProvider } from '@xyflow/react';

import { AppShell } from './components/layout/AppShell';

export const App = () => {
  return (
    <ReactFlowProvider>
      <AppShell />
    </ReactFlowProvider>
  );
};
