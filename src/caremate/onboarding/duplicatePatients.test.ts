import type { Patient } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { describe, expect, test, vi } from 'vitest';
import { NIGERIA_NIN_SYSTEM } from '../configuration/nigeria';
import { findSimilarPatients, patientMatchLabel, patientMatchesNin } from './duplicatePatients';

const named = (id: string, family: string): Patient => ({
  resourceType: 'Patient',
  id,
  name: [{ given: ['Ada'], family }],
});

describe('similar patients', () => {
  test('puts an exact NIN match ahead of a name match and drops duplicates', async () => {
    const medplum = new MockClient();
    const ninMatch = {
      ...named('nin', 'Okeke'),
      identifier: [{ system: NIGERIA_NIN_SYSTEM, value: '12345678901' }],
    };
    const nameMatch = named('name', 'Okeke');
    const search = vi.spyOn(medplum, 'searchResources').mockImplementation((async (
      _type: string,
      query: { identifier?: string } | undefined
    ) => {
      return query?.identifier ? [ninMatch] : [nameMatch, ninMatch];
    }) as any);

    const matches = await findSimilarPatients(medplum, {
      firstName: 'Ada',
      lastName: 'Okeke',
      nin: '1234 5678 901',
    });

    expect(search).toHaveBeenCalledWith('Patient', { name: 'Ada Okeke', _count: '8' });
    expect(matches.map((patient) => patient.id)).toEqual(['nin', 'name']);
    expect(patientMatchesNin(ninMatch, '12345678901')).toBe(true);
    expect(patientMatchLabel(nameMatch)).toBe('Ada Okeke');
  });
});
