import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter';
import App from './App';
import { reportRendererError } from './reportError';

// Errors outside React's render path (event handlers, async code) are mirrored to the main-process log.
window.addEventListener('error', (event) => {
  reportRendererError('window.error', event.error ?? event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  reportRendererError('unhandledrejection', event.reason);
});

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(React.createElement(App));
}
