import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminApp } from './admin/AdminApp';
import { isConfigured } from './config';
import './index.css';
import { PlayerApp, SpectatorApp } from './player/PlayerApp';
import { Card, Centered } from './ui/common';

function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

function App() {
  const hash = useHash();
  if (!isConfigured) {
    return (
      <Centered>
        <Card className="max-w-lg">
          <h1 className="mb-2 text-xl font-bold">Firebase не настроен</h1>
          <p className="text-white/70">Заполните apiKey и appId в src/config.ts — инструкция в README.</p>
        </Card>
      </Centered>
    );
  }
  if (hash === '#admin') return <AdminApp />;
  if (hash === '#screen') return <SpectatorApp />;
  return <PlayerApp />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
