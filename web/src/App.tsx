import { useEffect } from 'react';
import { bindEngineToStore } from './audio/bindEngine';
import { Grid } from './ui/Grid';
import { TextEditor } from './ui/TextEditor';
import { TransportBar } from './ui/TransportBar';

export function App() {
  useEffect(() => bindEngineToStore(), []);

  return (
    <main className="app">
      <TransportBar />
      <Grid />
      <TextEditor />
    </main>
  );
}
