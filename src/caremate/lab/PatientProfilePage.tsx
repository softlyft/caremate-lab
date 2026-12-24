import { Button, Group, Select, Stack, Text, TextInput } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import type { Patient, ServiceRequest } from '@medplum/fhirtypes';
import { Loading, useMedplum } from '@medplum/react';
import { type ChangeEvent, type JSX, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { draftFor, listPatientOrders, patientName, updatePatient } from './api';
import { useLabAccess } from './LabAccess';
import { LabError, LabPage } from './LabPage';
import { choiceLabel, ORDER_STATES, orderFacts } from './model';
import { emptyOnboardingDraft, type OnboardingDraft } from '../onboarding/patientDraft';

export function PatientProfilePage(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const access = useLabAccess();
  const { patientId = '' } = useParams();
  const [patient, setPatient] = useState<Patient>();
  const [draft, setDraft] = useState<OnboardingDraft>(emptyOnboardingDraft);
  const [orders, setOrders] = useState<ServiceRequest[]>([]);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [loaded, history] = await Promise.all([
          medplum.readResource('Patient', patientId),
          listPatientOrders(medplum, patientId),
        ]);
        if (!active) {
          return;
        }
        setPatient(loaded);
        setDraft(draftFor(loaded));
        setOrders(history);
        setError(undefined);
      } catch (loadError) {
        if (active) {
          setError(normalizeErrorString(loadError));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [medplum, patientId]);

  const update =
    (field: keyof OnboardingDraft) =>
    (event: ChangeEvent<HTMLInputElement>): void => {
      const value = event.currentTarget.value;
      setDraft((current) => ({ ...current, [field]: value }));
    };

  return (
    <LabPage
      title={patient ? patientName(patient) : 'Patient'}
      action={
        access.can('placeOrder') ? (
          <Button onClick={() => void navigate(`/lab/orders/new?patient=${patientId}`)} disabled={!patient}>
            New order
          </Button>
        ) : undefined
      }
    >
      <LabError error={error} />
      {!patient && !error && <Loading />}
      {patient && (
        <Stack gap="lg">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setSaving(true);
              void updatePatient(medplum, patient, draft)
                .then((saved) => {
                  setPatient(saved);
                  setDraft(draftFor(saved));
                  setError(undefined);
                })
                .catch((saveError: unknown) => setError(normalizeErrorString(saveError)))
                .finally(() => setSaving(false));
            }}
          >
            <Stack>
              <Group grow>
                <TextInput label="First name" required value={draft.firstName} onChange={update('firstName')} />
                <TextInput label="Middle name" value={draft.middleName} onChange={update('middleName')} />
                <TextInput label="Last name" required value={draft.lastName} onChange={update('lastName')} />
              </Group>
              <Group grow>
                <TextInput label="Phone" value={draft.phone} onChange={update('phone')} />
                <TextInput label="Email" value={draft.email} onChange={update('email')} />
                <TextInput label="Date of birth" type="date" value={draft.birthDate} onChange={update('birthDate')} />
              </Group>
              <Group grow>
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
                  onChange={(value) => setDraft((current) => ({ ...current, gender: (value as OnboardingDraft['gender']) ?? '' }))}
                />
                <TextInput label="NIN" description="Optional. 11 digits." value={draft.nin} onChange={update('nin')} />
              </Group>
              <Group grow>
                <TextInput label="Street" value={draft.street} onChange={update('street')} />
                <TextInput label="City" value={draft.city} onChange={update('city')} />
                <TextInput label="State" value={draft.state} onChange={update('state')} />
              </Group>
              {access.can('updatePatient') && (
                <Group justify="flex-end">
                  <Button type="submit" loading={saving}>
                    Save patient
                  </Button>
                </Group>
              )}
            </Stack>
          </form>
          <div>
            <Text fw={600} mb="xs">
              Orders
            </Text>
            <Stack gap="xs">
              {orders.length === 0 && <Text c="dimmed">No laboratory orders for this patient.</Text>}
              {orders.map((order) => {
                const facts = orderFacts(order);
                return (
                  <Text key={order.id} component={Link} to={`/lab/orders/${order.id}`}>
                    {facts.number} · {choiceLabel(ORDER_STATES, facts.status)}
                  </Text>
                );
              })}
            </Stack>
          </div>
        </Stack>
      )}
    </LabPage>
  );
}
