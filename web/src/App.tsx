import { useEffect } from 'react';
import { bindEngineToStore } from './audio/bindEngine';
import { Grid } from './ui/Grid';
import { HelpPanel } from './ui/HelpPanel';
import { Mixer } from './ui/Mixer';
import { TextEditor } from './ui/TextEditor';
import { TransportBar } from './ui/TransportBar';
import { useTransportKeys } from './ui/useTransportKeys';

export function App() {
  useEffect(() => bindEngineToStore(), []);
  useTransportKeys();

  return (
    <main className="app">
      <TransportBar />
      <p className="hints">
        espacio play/stop · clic prende/apaga · shift+clic acento/ghost · editá el texto abajo
      </p>
      <HelpPanel />
      <Grid />
      <TextEditor />
      <Mixer />
    </main>
  );
}
