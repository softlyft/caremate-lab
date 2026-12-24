import { Button, Stack, Text } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import type { ServiceRequest } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { type JSX, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { LIST_CAPS, listOrders } from './api';
import { useLabAccess } from './LabAccess';
import { LabError, LabPage, ListCap } from './LabPage';
import { choiceLabel, ORDER_STATES, orderFacts } from './model';

export function OrdersPage(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const access = useLabAccess();
  const [orders, setOrders] = useState<ServiceRequest[]>([]);
  const [error, setError] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    try {
      setOrders(await listOrders(medplum));
      setError(undefined);
    } catch (loadError) {
      setError(normalizeErrorString(loadError));
    }
  }, [medplum]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <LabPage
      title="Orders"
      action={
        access.can('placeOrder') ? <Button onClick={() => void navigate('/lab/orders/new')}>New order</Button> : undefined
      }
    >
      <LabError error={error} />
      <Stack gap="xs">
        <ListCap count={orders.length} cap={LIST_CAPS.orders} noun="orders" />
        {orders.length === 0 && <Text c="dimmed">No orders yet.</Text>}
        {orders.map((order) => {
          const facts = orderFacts(order);
          return (
            <Text key={order.id} component={Link} to={`/lab/orders/${order.id}`}>
              {facts.number} · {order.subject?.display ?? 'Patient'} · {choiceLabel(ORDER_STATES, facts.status)} ·{' '}
              {order.priority ?? 'routine'}
            </Text>
          );
        })}
      </Stack>
    </LabPage>
  );
}
