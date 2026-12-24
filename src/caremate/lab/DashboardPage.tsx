import { SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { normalizeErrorString } from '@medplum/core';
import { loadSnapshot, type LabSnapshot } from './api';
import { useLabAccess } from './LabAccess';
import { choiceLabel, ORDER_STATES } from './model';
import { LabError, LabLoading, LabPage } from './LabPage';

export function DashboardPage(): JSX.Element {
  const medplum = useMedplum();
  const access = useLabAccess();
  const [snapshot, setSnapshot] = useState<LabSnapshot>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      setSnapshot(await loadSnapshot(medplum, new Date()));
      setError(undefined);
    } catch (loadError) {
      setError(normalizeErrorString(loadError));
    } finally {
      setLoading(false);
    }
  }, [medplum]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <LabPage title="Laboratory today">
      <LabError error={error} />
      {access.unrestricted && (
        <Text size="sm" mb="md">
          Laboratory roles are not assigned on this account. The server still uses the project default access. An
          administrator can assign roles under Administration.
        </Text>
      )}
      {access.roles.length > 0 && !access.enforced && (
        <Text size="sm" mb="md">
          Roles are recorded for this account, but the server access policy has not been replaced yet. Save the roles
          again under Administration.
        </Text>
      )}
      <LabLoading loading={loading && !snapshot}>
        {snapshot && (
          <Stack gap="lg">
            <SimpleGrid cols={{ base: 2, sm: 4 }}>
              <Stat label="Patients" value={snapshot.patients} href="/Patient" />
              <Stat label="Orders today" value={snapshot.ordersToday} href="/lab/orders" />
              <Stat label="Samples pending" value={snapshot.samplesPending} href="/lab/specimens" />
              <Stat label="Work in progress" value={snapshot.inProgress} href="/lab/worklists" />
              <Stat label="Awaiting verification" value={snapshot.awaitingVerification} href="/lab/results" />
              <Stat label="Reports released today" value={snapshot.reportsToday} href="/lab/reports" />
              <Stat label="Outstanding balances" value={snapshot.outstanding} href="/lab/payments" />
            </SimpleGrid>
            <div>
              <Text fw={600} mb="xs">
                Recent orders
              </Text>
              <Stack gap="xs">
                {snapshot.recent.length === 0 && <Text c="dimmed">No laboratory orders yet.</Text>}
                {snapshot.recent.map((order) => (
                  <UnstyledButton key={order.id} component={Link} to={`/lab/orders/${order.id}`}>
                    <Text>
                      {order.number} · {order.patient} · {choiceLabel(ORDER_STATES, order.status)}
                    </Text>
                  </UnstyledButton>
                ))}
              </Stack>
            </div>
          </Stack>
        )}
      </LabLoading>
    </LabPage>
  );
}

function Stat({ label, value, href }: { label: string; value: number; href: string }): JSX.Element {
  return (
    <UnstyledButton component={Link} to={href}>
      <Stack gap={0}>
        <Text size="xl" fw={700}>
          {value}
        </Text>
        <Text size="sm" c="dimmed">
          {label}
        </Text>
      </Stack>
    </UnstyledButton>
  );
}
