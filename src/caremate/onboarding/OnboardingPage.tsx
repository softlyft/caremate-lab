import { Alert, Button, Group, Select, Stack, Stepper, Text, TextInput, Title } from '@mantine/core';
import { showNotification } from '@mantine/notifications';
import { normalizeErrorString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { Document, useMedplum } from '@medplum/react';
import type { ChangeEvent, JSX } from 'react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { findSimilarPatients, patientMatchLabel, patientMatchesNin } from './duplicatePatients';
import { buildPatientPortalInvite, invitePatientToPortal, portalInviteNotice } from './invitePatient';
import { buildPatient, emptyOnboardingDraft, validateOnboarding, type OnboardingDraft } from './patientDraft';

const steps = ['Name', 'Contact', 'Identity', 'Emergency contact', 'Review'] as const;

export function OnboardingPage(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<OnboardingDraft>(emptyOnboardingDraft);
  const [error, setError] = useState<string | undefined>();
  const [matches, setMatches] = useState<Patient[] | undefined>();
  const [saving, setSaving] = useState(false);

  const update =
    (field: keyof OnboardingDraft) =>
    (event: ChangeEvent<HTMLInputElement>): void => {
      const value = event.currentTarget.value;
      setDraft((current) => ({ ...current, [field]: value }));
      setError(undefined);
      setMatches(undefined);
    };

  const errorForStep = (target: number): string | undefined => {
    if (target > 0) {
      const nameError = validateOnboarding({ ...draft, nin: '', email: '' });
      if (nameError) {
        return nameError;
      }
    }
    if (target > 1 && draft.email.trim()) {
      const emailError = validateOnboarding({
        ...emptyOnboardingDraft,
        firstName: 'A',
        lastName: 'B',
        email: draft.email,
      });
      if (emailError) {
        return emailError;
      }
    }
    if (target > 2 && draft.nin.trim()) {
      const ninError = validateOnboarding({ ...emptyOnboardingDraft, firstName: 'A', lastName: 'B', nin: draft.nin });
      if (ninError) {
        return ninError;
      }
    }
    return undefined;
  };

  const goToStep = (target: number): void => {
    const stepError = errorForStep(target);
    if (stepError) {
      setError(stepError);
      return;
    }
    setError(undefined);
    setStep(target);
  };

  const save = async (forceNew = false): Promise<void> => {
    const validationError = validateOnboarding(draft);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(undefined);
    try {
      if (!forceNew) {
        const similar = await findSimilarPatients(medplum, draft);
        if (similar.length > 0) {
          setMatches(similar);
          return;
        }
      }
      setMatches(undefined);
      const patient = await medplum.createResource<Patient>(buildPatient(draft));
      const invite = buildPatientPortalInvite(patient, draft);
      const projectId = medplum.getProject()?.id;
      if (invite && projectId) {
        try {
          const result = await invitePatientToPortal(medplum, projectId, invite);
          const notice = portalInviteNotice(result);
          showNotification({ color: notice.color, message: notice.message });
        } catch (inviteError) {
          showNotification({
            color: 'red',
            message: `The patient was saved, but the portal login was not created. ${normalizeErrorString(inviteError)}`,
            autoClose: false,
          });
        }
      }
      await navigate(`/Patient/${patient.id}`);
    } catch (saveError) {
      const message = normalizeErrorString(saveError);
      setError(message);
      showNotification({ color: 'red', message, autoClose: false });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Document width={760}>
      <Stack gap="lg">
        <div>
          <Title order={2}>Register a patient</Title>
          <Text c="dimmed" size="sm">
            Only first name and last name are required. Phone, date of birth, sex, and NIN are optional. An email
            address creates the patient's portal login and sends a link to set their password.
          </Text>
        </div>
        <Stepper active={step} onStepClick={goToStep}>
          <Stepper.Step label="Name">
            <NameStep draft={draft} update={update} />
          </Stepper.Step>
          <Stepper.Step label="Contact">
            <ContactStep draft={draft} update={update} />
          </Stepper.Step>
          <Stepper.Step label="Identity">
            <IdentityStep
              draft={draft}
              update={update}
              onGenderChange={(gender) => {
                setDraft((current) => ({ ...current, gender }));
                setError(undefined);
                setMatches(undefined);
              }}
            />
          </Stepper.Step>
          <Stepper.Step label="Emergency contact">
            <EmergencyStep draft={draft} update={update} />
          </Stepper.Step>
          <Stepper.Step label="Review">
            <ReviewStep draft={draft} />
          </Stepper.Step>
        </Stepper>
        {error && (
          <Alert color="red" title="Check the form">
            {error}
          </Alert>
        )}
        {matches && matches.length > 0 && (
          <Alert
            color="yellow"
            title={
              matches.some((patient) => patientMatchesNin(patient, draft.nin))
                ? 'This NIN is already on a chart'
                : 'A similar chart already exists'
            }
          >
            <Stack gap="xs" mt="xs">
              <Text size="sm">Open the existing patient, or register a new patient if this is someone else.</Text>
              {matches.map((patient) => (
                <Group key={patient.id} justify="space-between">
                  <Text size="sm">
                    {patientMatchLabel(patient)}
                    {patientMatchesNin(patient, draft.nin) ? ' · Same NIN' : ''}
                  </Text>
                  <Button variant="default" onClick={() => void navigate(`/Patient/${patient.id}`)}>
                    Open patient
                  </Button>
                </Group>
              ))}
              <Group justify="flex-end">
                <Button loading={saving} onClick={() => void save(true)}>
                  Register as a new patient
                </Button>
              </Group>
            </Stack>
          </Alert>
        )}
        <Group justify="space-between">
          <Button variant="default" disabled={step === 0 || saving} onClick={() => setStep((current) => current - 1)}>
            Back
          </Button>
          {step < steps.length - 1 ? (
            <Button onClick={() => goToStep(step + 1)}>Next</Button>
          ) : (
            <Button loading={saving} onClick={() => void save()}>
              Register patient
            </Button>
          )}
        </Group>
      </Stack>
    </Document>
  );
}

function NameStep({
  draft,
  update,
}: {
  draft: OnboardingDraft;
  update: (field: keyof OnboardingDraft) => (event: ChangeEvent<HTMLInputElement>) => void;
}): JSX.Element {
  return (
    <Stack mt="md">
      <TextInput label="First name" required value={draft.firstName} onChange={update('firstName')} />
      <TextInput label="Middle name" value={draft.middleName} onChange={update('middleName')} />
      <TextInput label="Last name" required value={draft.lastName} onChange={update('lastName')} />
    </Stack>
  );
}

function ContactStep({
  draft,
  update,
}: {
  draft: OnboardingDraft;
  update: (field: keyof OnboardingDraft) => (event: ChangeEvent<HTMLInputElement>) => void;
}): JSX.Element {
  return (
    <Stack mt="md">
      <TextInput label="Phone" value={draft.phone} onChange={update('phone')} />
      <TextInput
        label="Email"
        description="Creates the portal login and sends the password link."
        value={draft.email}
        onChange={update('email')}
      />
      <TextInput label="Street" value={draft.street} onChange={update('street')} />
      <TextInput label="City" value={draft.city} onChange={update('city')} />
      <TextInput label="State" value={draft.state} onChange={update('state')} />
      <TextInput label="Postal code" value={draft.postalCode} onChange={update('postalCode')} />
    </Stack>
  );
}

function IdentityStep({
  draft,
  update,
  onGenderChange,
}: {
  draft: OnboardingDraft;
  update: (field: keyof OnboardingDraft) => (event: ChangeEvent<HTMLInputElement>) => void;
  onGenderChange: (gender: OnboardingDraft['gender']) => void;
}): JSX.Element {
  return (
    <Stack mt="md">
      <TextInput label="Date of birth" type="date" value={draft.birthDate} onChange={update('birthDate')} />
      <Select
        label="Sex"
        clearable
        data={[
          { value: 'female', label: 'Female' },
          { value: 'male', label: 'Male' },
          { value: 'other', label: 'Other' },
          { value: 'unknown', label: 'Unknown' },
        ]}
        value={draft.gender || null}
        onChange={(value) => onGenderChange((value as OnboardingDraft['gender']) ?? '')}
      />
      <TextInput
        label="National Identification Number (NIN)"
        description="Optional. 11 digits."
        value={draft.nin}
        onChange={update('nin')}
        inputMode="numeric"
      />
    </Stack>
  );
}

function EmergencyStep({
  draft,
  update,
}: {
  draft: OnboardingDraft;
  update: (field: keyof OnboardingDraft) => (event: ChangeEvent<HTMLInputElement>) => void;
}): JSX.Element {
  return (
    <Stack mt="md">
      <TextInput label="Contact first name" value={draft.emergencyFirstName} onChange={update('emergencyFirstName')} />
      <TextInput label="Contact last name" value={draft.emergencyLastName} onChange={update('emergencyLastName')} />
      <TextInput label="Contact phone" value={draft.emergencyPhone} onChange={update('emergencyPhone')} />
    </Stack>
  );
}

function ReviewStep({ draft }: { draft: OnboardingDraft }): JSX.Element {
  const rows = [
    ['First name', draft.firstName],
    ['Middle name', draft.middleName],
    ['Last name', draft.lastName],
    ['Phone', draft.phone],
    ['Email', draft.email],
    ['Street', draft.street],
    ['City', draft.city],
    ['State', draft.state],
    ['Postal code', draft.postalCode],
    ['Date of birth', draft.birthDate],
    ['Sex', draft.gender],
    ['NIN', draft.nin],
    ['Emergency contact', [draft.emergencyFirstName, draft.emergencyLastName].filter(Boolean).join(' ')],
    ['Emergency phone', draft.emergencyPhone],
  ].filter((row): row is [string, string] => Boolean(row[1]?.trim()));

  return (
    <Stack mt="md" gap="xs">
      {rows.map(([label, value]) => (
        <Text key={label}>
          <Text span fw={600}>
            {label}:{' '}
          </Text>
          {value}
        </Text>
      ))}
    </Stack>
  );
}
