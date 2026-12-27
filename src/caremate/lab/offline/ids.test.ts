import type { Bundle } from '@medplum/fhirtypes';
import { describe, expect, test } from 'vitest';
import { assignLocalIds, rewriteReferences } from './ids';

describe('offline identifiers', () => {
  test('assigns local ids and rewrites transaction references', () => {
    const bundle: Bundle = {
      resourceType: 'Bundle',
      type: 'transaction',
      entry: [
        {
          fullUrl: 'urn:uuid:order',
          resource: { resourceType: 'ServiceRequest', status: 'active', intent: 'order', subject: { reference: 'Patient/p1' } },
          request: { method: 'POST', url: 'ServiceRequest' },
        },
        {
          fullUrl: 'urn:uuid:test',
          resource: {
            resourceType: 'ServiceRequest',
            status: 'active',
            intent: 'order',
            subject: { reference: 'Patient/p1' },
            basedOn: [{ reference: 'urn:uuid:order' }],
          },
          request: { method: 'POST', url: 'ServiceRequest' },
        },
      ],
    };
    const assigned = assignLocalIds(bundle);
    const order = assigned.created[0];
    const testRequest = assigned.created[1];
    expect(order.id?.startsWith('local-')).toBe(true);
    expect(testRequest.resourceType === 'ServiceRequest' && testRequest.basedOn?.[0]?.reference).toBe(
      `ServiceRequest/${order.id}`
    );
  });

  test('rewrites a local reference to the server id', () => {
    const rewritten = rewriteReferences(
      { reference: 'Patient/local-1' },
      new Map([
        ['local-1', 'server-1'],
        ['Patient/local-1', 'Patient/server-1'],
      ])
    );
    expect(rewritten.reference).toBe('Patient/server-1');
  });
});
