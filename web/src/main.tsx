// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import '../../vendor/brand/css/fonts.css';
import { CssBaseline, useMediaQuery } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { App, type AppProps } from './App';
import { readGamepads } from './controls';
import { fetchBytes, readPageConfig } from './play';
import { createPageTheme } from './theme';

function localStorageOrNull(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// The page in the light or dark mode of the reader's system setting.
function Page(props: AppProps) {
  const dark = useMediaQuery('(prefers-color-scheme: dark)');
  const theme = useMemo(() => createPageTheme(dark ? 'dark' : 'light'), [dark]);
  const touch = useMediaQuery('(pointer: coarse)');
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      <App {...props} touch={touch} gamepads={readGamepads} />
    </ThemeProvider>
  );
}

const root = document.getElementById('root');
if (!root) {
  throw new Error('The page has no element with the id root.');
}
createRoot(root).render(
  <StrictMode>
    <Page config={readPageConfig(root.dataset)} storage={localStorageOrNull()} fetchBytes={fetchBytes} />
  </StrictMode>,
);
