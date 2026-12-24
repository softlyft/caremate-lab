import { Loading, useMedplum, useMedplumProfile } from '@medplum/react';
import { createContext, type JSX, type ReactNode, useContext, useEffect, useState } from 'react';
import { loadLabAccess, type LabAccess } from './accessApi';
import type { LabAction } from './access';
import { LabPage } from './LabPage';
import { Text } from '@mantine/core';

const LabAccessContext = createContext<LabAccess | undefined>(undefined);

const fallback: LabAccess = {
  roles: [],
  unrestricted: false,
  enforced: false,
  can: () => false,
};

export function LabAccessProvider({ children }: { children: ReactNode }): JSX.Element {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const [access, setAccess] = useState<LabAccess>();

  useEffect(() => {
    let active = true;
    if (!profile) {
      setAccess(undefined);
      return;
    }
    void loadLabAccess(medplum)
      .then((next) => {
        if (active) {
          setAccess(next);
        }
      })
      .catch(() => {
        if (active) {
          setAccess(fallback);
        }
      });
    return () => {
      active = false;
    };
  }, [medplum, profile]);

  if (profile && !access) {
    return <Loading />;
  }

  return <LabAccessContext.Provider value={access ?? fallback}>{children}</LabAccessContext.Provider>;
}

export function useLabAccess(): LabAccess {
  return useContext(LabAccessContext) ?? fallback;
}

export function RequireLab({ action, children }: { action: LabAction; children: JSX.Element }): JSX.Element {
  const access = useLabAccess();
  if (!access.can(action)) {
    return (
      <LabPage title="Not available">
        <Text>Your laboratory role does not include this page.</Text>
      </LabPage>
    );
  }
  return children;
}
