import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './App.css';
import {
  applyResolvedTheme,
  detectSystemPrefersDark,
  loadThemePreference,
  resolveTheme,
} from './ui/themePreferences';

applyResolvedTheme(resolveTheme(loadThemePreference(), detectSystemPrefersDark()));

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('The application root element was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
