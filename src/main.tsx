import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { StandaloneHudApp } from './components/overlays/StandaloneHudApp';
import './index.css';

const isHudMode =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('mode') === 'hud';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isHudMode ? <StandaloneHudApp /> : <App />}</React.StrictMode>
);
