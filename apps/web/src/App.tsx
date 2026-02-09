import { ReactFlow, Background, Controls, MiniMap } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

export const App = () => {
  return (
    <div className="h-screen w-screen">
      <ReactFlow nodes={[]} edges={[]} fitView>
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  );
};
