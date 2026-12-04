import { Button, Stack, Text } from '@mantine/core';
import type { JSX } from 'react';
import { code39Bars } from './barcode';

export function AccessionLabel({
  accession,
  patient,
  specimenType,
  orderNumber,
}: {
  accession: string;
  patient: string;
  specimenType: string;
  orderNumber: string;
}): JSX.Element {
  const { bars, width } = code39Bars(accession);
  return (
    <Stack gap={4} className="lab-label" align="flex-start">
      <svg viewBox={`0 0 ${width} 72`} width={Math.min(width * 2, 280)} height={72} role="img" aria-label={accession}>
        {bars.map((bar) => (
          <rect key={`${bar.x}-${bar.width}`} x={bar.x} y={0} width={bar.width} height={46} fill="#172033" />
        ))}
        <text x={width / 2} y={64} textAnchor="middle" fontSize="10" fontFamily="sans-serif">
          {accession}
        </text>
      </svg>
      <Text size="sm" fw={600}>
        {patient}
      </Text>
      <Text size="xs" c="dimmed">
        {specimenType || 'Specimen'} · {orderNumber}
      </Text>
      <Button variant="default" size="xs" onClick={() => window.print()}>
        Print label
      </Button>
    </Stack>
  );
}
