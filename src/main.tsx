import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/theme.css';
import { initDeviceView } from './lib/deviceView';
import { initGlobalErrorReporting } from './lib/errorReporting';

initDeviceView();
initGlobalErrorReporting();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
