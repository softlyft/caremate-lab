import type { Patient, ServiceRequest } from '@medplum/fhirtypes';
import { describe, expect, test } from 'vitest';
import { searchLocal } from './query';

const patient: Patient = {
  resourceType: 'Patient',
  id: 'p1',
  name: [{ given: ['Ada'], family: 'Okeke' }],
  identifier: [{ system: 'urn:caremate:sid:ng-nin', value: '123' }],
};

const order: ServiceRequest = {
  resourceType: 'ServiceRequest',
  id: 'o1',
  status: 'active',
  intent: 'order',
  subject: { reference: 'Patient/p1' },
  category: [{ coding: [{ system: 'urn:caremate:lab:role', code: 'order' }] }],
  identifier: [{ system: 'urn:caremate:lab:order-number', value: 'O-1' }],
  authoredOn: '2026-12-25T08:00:00.000Z',
  meta: { lastUpdated: '2026-12-25T09:00:00.000Z' },
};

describe('local laboratory search', () => {
  test('finds a patient by name and identifier', () => {
    expect(searchLocal([patient], { name: 'okeke' })).toHaveLength(1);
    expect(searchLocal([patient], { identifier: 'urn:caremate:sid:ng-nin|123' })).toHaveLength(1);
    expect(searchLocal([patient], { name: 'bello' })).toHaveLength(0);
  });

  test('finds an order by category, subject, and authored date', () => {
    expect(searchLocal([order], { category: 'urn:caremate:lab:role|order', subject: 'Patient/p1' })).toHaveLength(1);
    expect(searchLocal([order], { authored: ['ge2026-12-25T00:00:00.000Z', 'lt2026-12-26T00:00:00.000Z'] })).toHaveLength(1);
    expect(searchLocal([order], { category: 'urn:caremate:lab:role|test' })).toHaveLength(0);
  });
});
