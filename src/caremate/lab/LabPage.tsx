import { Alert, Group, Text, Title } from '@mantine/core';
import { Document, Loading } from '@medplum/react';
import { type JSX, type ReactNode } from 'react';

export function LabPage({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}): JSX.Element {
  return (
    <Document width={980}>
      <Group justify="space-between" align="flex-start" mb="md">
        <Title order={2}>{title}</Title>
        {action}
      </Group>
      {children}
    </Document>
  );
}

export function LabError({ error }: { error?: string }): JSX.Element | null {
  if (!error) {
    return null;
  }
  return (
    <Alert color="red" mb="md">
      {error}
    </Alert>
  );
}

export function ListCap({ count, cap, noun }: { count: number; cap: number; noun: string }): JSX.Element | null {
  if (count < cap) {
    return null;
  }
  return (
    <Text size="sm" c="dimmed">
      Showing the most recent {cap} {noun}.
    </Text>
  );
}

export function LabLoading({ loading, children }: { loading: boolean; children: ReactNode }): JSX.Element {
  if (loading) {
    return <Loading />;
  }
  return <>{children}</>;
}
