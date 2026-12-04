import type { Patient } from '@medplum/fhirtypes';
import { NIGERIA_ADDRESS_COUNTRY, NIGERIA_NIN_SYSTEM } from '../configuration/nigeria';

export interface OnboardingDraft {
  firstName: string;
  middleName: string;
  lastName: string;
  birthDate: string;
  gender: Patient['gender'] | '';
  phone: string;
  email: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  nin: string;
  emergencyFirstName: string;
  emergencyLastName: string;
  emergencyPhone: string;
}

export const emptyOnboardingDraft: OnboardingDraft = {
  firstName: '',
  middleName: '',
  lastName: '',
  birthDate: '',
  gender: '',
  phone: '',
  email: '',
  street: '',
  city: '',
  state: '',
  postalCode: '',
  nin: '',
  emergencyFirstName: '',
  emergencyLastName: '',
  emergencyPhone: '',
};

function trimmed(value: string): string {
  return value.trim();
}

export function normalizeNin(value: string): string {
  return value.replace(/\s/g, '');
}

export function validateOnboarding(draft: OnboardingDraft): string | undefined {
  if (!trimmed(draft.firstName) || !trimmed(draft.lastName)) {
    return 'Enter a first name and a last name.';
  }

  const nin = normalizeNin(draft.nin);
  if (nin && !/^\d{11}$/.test(nin)) {
    return 'NIN must be 11 digits, or leave it blank.';
  }

  const email = trimmed(draft.email);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address, or leave it blank.';
  }

  return undefined;
}

export function buildPatient(draft: OnboardingDraft): Patient {
  const error = validateOnboarding(draft);
  if (error) {
    throw new Error(error);
  }

  const given = [trimmed(draft.firstName), trimmed(draft.middleName)].filter(Boolean);
  const telecom: NonNullable<Patient['telecom']> = [];
  const phone = trimmed(draft.phone);
  const email = trimmed(draft.email);
  if (phone) {
    telecom.push({ system: 'phone', value: phone });
  }
  if (email) {
    telecom.push({ system: 'email', value: email });
  }

  const street = trimmed(draft.street);
  const city = trimmed(draft.city);
  const state = trimmed(draft.state);
  const postalCode = trimmed(draft.postalCode);
  const hasAddress = Boolean(street || city || state || postalCode);

  const nin = normalizeNin(draft.nin);
  const emergencyFirstName = trimmed(draft.emergencyFirstName);
  const emergencyLastName = trimmed(draft.emergencyLastName);
  const emergencyPhone = trimmed(draft.emergencyPhone);
  const hasEmergencyContact = Boolean(emergencyFirstName || emergencyLastName || emergencyPhone);

  const patient: Patient = {
    resourceType: 'Patient',
    name: [
      {
        use: 'official',
        given,
        family: trimmed(draft.lastName),
      },
    ],
  };

  if (trimmed(draft.birthDate)) {
    patient.birthDate = trimmed(draft.birthDate);
  }
  if (draft.gender) {
    patient.gender = draft.gender;
  }
  if (telecom.length > 0) {
    patient.telecom = telecom;
  }
  if (hasAddress) {
    patient.address = [
      {
        use: 'home',
        line: street ? [street] : undefined,
        city: city || undefined,
        state: state || undefined,
        postalCode: postalCode || undefined,
        country: NIGERIA_ADDRESS_COUNTRY,
      },
    ];
  }
  if (nin) {
    patient.identifier = [
      {
        use: 'official',
        type: {
          coding: [
            {
              system: 'http://terminology.hl7.org/CodeSystem/v2-0203',
              code: 'NI',
              display: 'National unique individual identifier',
            },
          ],
        },
        system: NIGERIA_NIN_SYSTEM,
        value: nin,
      },
    ];
  }
  if (hasEmergencyContact) {
    const emergencyGiven = [emergencyFirstName].filter(Boolean);
    patient.contact = [
      {
        relationship: [
          {
            coding: [
              {
                system: 'http://terminology.hl7.org/CodeSystem/v2-0131',
                code: 'C',
                display: 'Emergency Contact',
              },
            ],
          },
        ],
        name:
          emergencyGiven.length > 0 || emergencyLastName
            ? { given: emergencyGiven.length > 0 ? emergencyGiven : undefined, family: emergencyLastName || undefined }
            : undefined,
        telecom: emergencyPhone ? [{ system: 'phone', value: emergencyPhone }] : undefined,
      },
    ];
  }

  return patient;
}

export function draftFromPatient(patient: Patient): OnboardingDraft {
  const name = patient.name?.[0];
  const address = patient.address?.[0];
  const contact = patient.contact?.[0];
  return {
    firstName: name?.given?.[0] ?? '',
    middleName: name?.given?.slice(1).join(' ') ?? '',
    lastName: name?.family ?? '',
    birthDate: patient.birthDate ?? '',
    gender: patient.gender ?? '',
    phone: patient.telecom?.find((item) => item.system === 'phone')?.value ?? '',
    email: patient.telecom?.find((item) => item.system === 'email')?.value ?? '',
    street: address?.line?.[0] ?? '',
    city: address?.city ?? '',
    state: address?.state ?? '',
    postalCode: address?.postalCode ?? '',
    nin: patient.identifier?.find((item) => item.system === NIGERIA_NIN_SYSTEM)?.value ?? '',
    emergencyFirstName: contact?.name?.given?.[0] ?? '',
    emergencyLastName: contact?.name?.family ?? '',
    emergencyPhone: contact?.telecom?.find((item) => item.system === 'phone')?.value ?? '',
  };
}

export function withPatientDetails(patient: Patient, draft: OnboardingDraft): Patient {
  const next = buildPatient(draft);
  const updated: Patient = { ...patient, name: next.name };
  copyOptional(updated, next, 'birthDate');
  copyOptional(updated, next, 'gender');
  copyOptional(updated, next, 'telecom');
  copyOptional(updated, next, 'address');
  copyOptional(updated, next, 'identifier');
  copyOptional(updated, next, 'contact');
  return updated;
}

function copyOptional(target: Patient, source: Patient, key: 'birthDate' | 'gender' | 'telecom' | 'address' | 'identifier' | 'contact'): void {
  if (source[key] === undefined) {
    delete target[key];
    return;
  }
  Object.assign(target, { [key]: source[key] });
}
