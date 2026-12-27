import { Alert, Group, Text } from '@mantine/core';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import type { DesktopStatus } from '../../../desktop';

export function DesktopBanner(): JSX.Element | null {
  const [status, setStatus] = useState<DesktopStatus>();

  useEffect(() => {
    if (!window.caremateDesktop) {
      return;
    }
    let active = true;
    const load = (): void => {
      void window.caremateDesktop?.status().then((next) => {
        if (active) {
          setStatus(next);
        }
      });
    };
    load();
    const timer = window.setInterval(load, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!status) {
    return null;
  }

  const color = status.conflicts > 0 ? 'yellow' : status.online ? 'teal' : 'orange';
  const message = status.online
    ? status.pending > 0
      ? `Online. Sending ${status.pending} saved change${status.pending === 1 ? '' : 's'} to the laboratory server.`
      : 'Online. This computer is synced with the laboratory server.'
    : 'Offline. Work on this computer is saved here and will sync when the connection returns.';

  return (
    <Alert color={color} radius={0} py={8}>
      <Group justify="space-between">
        <Text size="sm">{message}</Text>
        <Text size="sm">
          Device {status.deviceCode}
          {status.conflicts > 0 ? ` · ${status.conflicts} sync conflict${status.conflicts === 1 ? '' : 's'}` : ''}
        </Text>
      </Group>
    </Alert>
  );
}
