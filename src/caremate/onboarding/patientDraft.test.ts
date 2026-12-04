import { describe, expect, test } from 'vitest';
import { NIGERIA_NIN_SYSTEM } from '../configuration/nigeria';
import { buildPatient, emptyOnboardingDraft, validateOnboarding } from './patientDraft';

describe('onboarding patient draft', () => {
  test('requires a first name and a last name', () => {
    expect(validateOnboarding(emptyOnboardingDraft)).toBe('Enter a first name and a last name.');
    expect(validateOnboarding({ ...emptyOnboardingDraft, firstName: 'Ada' })).toBe(
      'Enter a first name and a last name.'
    );
  });

  test('accepts a patient with only a first and last name', () => {
    const patient = buildPatient({ ...emptyOnboardingDraft, firstName: ' Ada ', lastName: 'Okeke' });

    expect(patient).toEqual({
      resourceType: 'Patient',
      name: [{ use: 'official', given: ['Ada'], family: 'Okeke' }],
    });
  });

  test('stores an 11-digit NIN and leaves it off when blank', () => {
    const withNin = buildPatient({
      ...emptyOnboardingDraft,
      firstName: 'Ada',
      lastName: 'Okeke',
      nin: '1234 5678 901',
    });
    expect(withNin.identifier?.[0]).toMatchObject({
      system: NIGERIA_NIN_SYSTEM,
      value: '12345678901',
    });
    expect(JSON.stringify(withNin)).not.toContain('us-ssn');

    const withoutNin = buildPatient({ ...emptyOnboardingDraft, firstName: 'Ada', lastName: 'Okeke', nin: '   ' });
    expect(withoutNin.identifier).toBeUndefined();
  });

  test('rejects a partial NIN', () => {
    expect(validateOnboarding({ ...emptyOnboardingDraft, firstName: 'Ada', lastName: 'Okeke', nin: '123' })).toBe(
      'NIN must be 11 digits, or leave it blank.'
    );
  });
});
