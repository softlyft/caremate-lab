// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import { Notifications } from '@mantine/notifications';
import '@mantine/notifications/styles.css';
import '@mantine/spotlight/styles.css';
import { MedplumClient } from '@medplum/core';
import { MedplumProvider } from '@medplum/react';
import '@medplum/react-scheduling/styles.css';
import '@medplum/react/styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter, createHashRouter } from 'react-router';
import { App } from './App';
import { DesktopMedplumClient } from './caremate/lab/offline/client';
import { caremateTheme } from './caremate/theme/theme';

const options = {
  onUnauthenticated: () => (window.location.href = window.caremateDesktop ? '/#/signin' : '/'),
  baseUrl: sessionStorage.getItem('medplum_base_url') || import.meta.env.MEDPLUM_BASE_URL || undefined,
  cacheTime: 60000,
  autoBatchTime: 100,
};

const medplum = window.caremateDesktop
  ? new DesktopMedplumClient(options, window.caremateDesktop)
  : new MedplumClient(options);

if (medplum instanceof DesktopMedplumClient) {
  medplum.startSync();
}

const router = window.caremateDesktop
  ? createHashRouter([{ path: '*', element: <App /> }])
  : createBrowserRouter([{ path: '*', element: <App /> }]);

const navigate = (path: string): Promise<void> => router.navigate(path);

const container = document.getElementById('root') as HTMLDivElement;
const root = createRoot(container);
root.render(
  <StrictMode>
    <MedplumProvider medplum={medplum} navigate={navigate}>
      <MantineProvider theme={caremateTheme}>
        <Notifications position="bottom-right" />
        <RouterProvider router={router} />
      </MantineProvider>
    </MedplumProvider>
  </StrictMode>
);
