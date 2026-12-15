import React from 'react';
import { createRoot } from 'react-dom/client';
import './fonts';
import './index.css';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('#root introuvable');
createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
