import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import './index.css';

// DEV: expose stores on window for manual testing (removed in production)
if (import.meta.env.DEV) {
  void import('./stores/agent-store').then((m) => {
    (window as unknown as Record<string, unknown>).__agentStore = m.useAgentStore;
  });
  void import('./stores/canvas-store').then((m) => {
    (window as unknown as Record<string, unknown>).__canvasStore = m.useCanvasStore;
  });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
