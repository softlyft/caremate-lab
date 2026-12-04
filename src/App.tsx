// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import type { SpotlightLinkAction } from '@medplum/react';
import { AppShell, Loading, useMedplum, useMedplumProfile } from '@medplum/react';
import {
  IconCash,
  IconClipboardList,
  IconFlask,
  IconLayoutDashboard,
  IconLibrary,
  IconListCheck,
  IconMicroscope,
  IconReportMedical,
  IconSettings,
  IconTestPipe,
  IconUserPlus,
  IconUsers,
} from '@tabler/icons-react';
import type { JSX } from 'react';
import { Suspense } from 'react';
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { CareMateLogo } from './caremate/brand/CareMateLogo';
import { CataloguePage } from './caremate/lab/CataloguePage';
import { DashboardPage } from './caremate/lab/DashboardPage';
import { FacilityPage } from './caremate/lab/FacilityPage';
import { NewOrderPage } from './caremate/lab/NewOrderPage';
import { OrderPage } from './caremate/lab/OrderPage';
import { OrdersPage } from './caremate/lab/OrdersPage';
import { PatientProfilePage } from './caremate/lab/PatientProfilePage';
import { PatientsPage } from './caremate/lab/PatientsPage';
import { PaymentsPage, ReportPage, ReportsPage, ResultsPage, SpecimensPage, WorklistsPage } from './caremate/lab/QueuePages';
import { OnboardingPage } from './caremate/onboarding/OnboardingPage';
import './caremate/theme/caremate.css';
import './index.css';
import { RegisterPage } from './pages/RegisterPage';
import { SignInPage } from './pages/SignInPage';

export function App(): JSX.Element | null {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const spotlightActions: SpotlightLinkAction[] = [
    {
      id: 'action-register-patient',
      href: '/onboarding',
      label: 'Register patient',
      leftSection: <IconUserPlus size={16} color="var(--mantine-color-dimmed)" />,
    },
    {
      id: 'action-new-order',
      href: '/lab/orders/new',
      label: 'New order',
      leftSection: <IconClipboardList size={16} color="var(--mantine-color-dimmed)" />,
    },
  ];

  if (medplum.isLoading()) {
    return null;
  }

  return (
    <AppShell
      logo={<CareMateLogo height={36} />}
      pathname={location.pathname}
      searchParams={searchParams}
      layoutVersion="v2"
      showLayoutVersionToggle={false}
      menus={
        profile
          ? [
              {
                links: [
                  { icon: <IconLayoutDashboard />, label: 'Dashboard', href: '/dashboard' },
                  { icon: <IconUsers />, label: 'Patients', href: '/Patient' },
                  { icon: <IconClipboardList />, label: 'Orders', href: '/lab/orders' },
                  { icon: <IconTestPipe />, label: 'Specimens', href: '/lab/specimens' },
                  { icon: <IconListCheck />, label: 'Worklists', href: '/lab/worklists' },
                  { icon: <IconMicroscope />, label: 'Results', href: '/lab/results' },
                  { icon: <IconReportMedical />, label: 'Reports', href: '/lab/reports' },
                  { icon: <IconCash />, label: 'Payments', href: '/lab/payments' },
                ],
              },
              {
                title: 'Setup',
                links: [
                  { icon: <IconUserPlus />, label: 'Register patient', href: '/onboarding' },
                  { icon: <IconFlask />, label: 'New order', href: '/lab/orders/new' },
                  { icon: <IconLibrary />, label: 'Catalogue', href: '/lab/catalogue' },
                  { icon: <IconSettings />, label: 'Administration', href: '/lab/admin' },
                ],
              },
            ]
          : undefined
      }
      resourceTypeSearchDisabled={true}
      spotlightPatientsOnly={true}
      spotlightActions={spotlightActions}
    >
      <Suspense fallback={<Loading />}>
        <Routes>
          {profile ? (
            <>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/getstarted" element={<Navigate to="/dashboard" replace />} />
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route path="/Patient/new" element={<Navigate to="/onboarding" replace />} />
              <Route path="/Patient" element={<PatientsPage />} />
              <Route path="/Patient/:patientId" element={<PatientProfilePage />} />
              <Route path="/lab/orders" element={<OrdersPage />} />
              <Route path="/lab/orders/new" element={<NewOrderPage />} />
              <Route path="/lab/orders/:orderId" element={<OrderPage />} />
              <Route path="/lab/specimens" element={<SpecimensPage />} />
              <Route path="/lab/worklists" element={<WorklistsPage />} />
              <Route path="/lab/results" element={<ResultsPage />} />
              <Route path="/lab/reports" element={<ReportsPage />} />
              <Route path="/lab/reports/:reportId" element={<ReportPage />} />
              <Route path="/lab/payments" element={<PaymentsPage />} />
              <Route path="/lab/catalogue" element={<CataloguePage />} />
              <Route path="/lab/admin" element={<FacilityPage />} />
              <Route path="/signin" element={<SignInPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </>
          ) : (
            <>
              <Route path="/signin" element={<SignInPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="*" element={<Navigate to="/signin" replace />} />
            </>
          )}
        </Routes>
      </Suspense>
    </AppShell>
  );
}
