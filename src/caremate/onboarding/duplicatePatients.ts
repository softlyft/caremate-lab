import type { MedplumClient } from '@medplum/core';
import { formatHumanName } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { NIGERIA_NIN_SYSTEM } from '../configuration/nigeria';
import { normalizeNin, type OnboardingDraft } from './patientDraft';

export async function findSimilarPatients(
  medplum: MedplumClient,
  draft: Pick<OnboardingDraft, 'firstName' | 'lastName' | 'nin'>
): Promise<Patient[]> {
  const name = `${draft.firstName} ${draft.lastName}`.trim();
  const byName = name ? await medplum.searchResources('Patient', { name, _count: '8' }) : [];
  const nin = normalizeNin(draft.nin);
  const byNin = nin
    ? await medplum.searchResources('Patient', {
        identifier: `${NIGERIA_NIN_SYSTEM}|${nin}`,
        _count: '5',
      })
    : [];

  const seen = new Set<string>();
  const matches: Patient[] = [];
  for (const patient of [...byNin, ...byName]) {
    const key = patient.id ?? `${patient.name?.[0]?.family ?? ''}:${patient.name?.[0]?.given?.join(' ') ?? ''}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    matches.push(patient);
  }
  return matches;
}

export function patientMatchLabel(patient: Patient): string {
  const name = patient.name?.[0] ? formatHumanName(patient.name[0]) : 'Unnamed patient';
  const phone = patient.telecom?.find((item) => item.system === 'phone')?.value;
  const details = [patient.birthDate, patient.gender, phone].filter(Boolean);
  return details.length > 0 ? `${name} · ${details.join(' · ')}` : name;
}

export function patientMatchesNin(patient: Patient, nin: string): boolean {
  const normalized = normalizeNin(nin);
  if (!normalized) {
    return false;
  }
  return (
    patient.identifier?.some(
      (identifier) => identifier.system === NIGERIA_NIN_SYSTEM && identifier.value === normalized
    ) ?? false
  );
}
