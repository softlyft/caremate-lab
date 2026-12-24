import { Button, Group, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { IconUserPlus } from '@tabler/icons-react';
import { type JSX, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { patientName, searchPatients } from './api';
import { useLabAccess } from './LabAccess';
import { LabError, LabPage } from './LabPage';

export function PatientsPage(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const access = useLabAccess();
  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [error, setError] = useState<string>();

  const load = async (name = query): Promise<void> => {
    try {
      setPatients(await searchPatients(medplum, name));
      setError(undefined);
    } catch (loadError) {
      setError(normalizeErrorString(loadError));
    }
  };

  useEffect(() => {
    void load('');
    // The first view is the latest patients. Search runs when the form is submitted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medplum]);

  return (
    <LabPage
      title="Patients"
      action={
        access.can('registerPatient') ? (
          <Button leftSection={<IconUserPlus size={16} />} onClick={() => void navigate('/onboarding')}>
            Register patient
          </Button>
        ) : undefined
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <Group align="flex-end" mb="md">
          <TextInput
            label="Search by name"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            style={{ flex: 1 }}
          />
          <Button type="submit">Search</Button>
        </Group>
      </form>
      <LabError error={error} />
      <Stack gap="xs">
        {patients.length === 0 && <Text c="dimmed">No patients yet. Register the first walk-in or referral.</Text>}
        {patients.map((patient) => (
          <UnstyledButton key={patient.id} component={Link} to={`/Patient/${patient.id}`}>
            <Text>{patientName(patient)}</Text>
            <Text size="xs" c="dimmed">
              {[patient.birthDate, patient.gender, patient.telecom?.find((item) => item.system === 'phone')?.value]
                .filter(Boolean)
                .join(' · ') || 'No extra details'}
            </Text>
          </UnstyledButton>
        ))}
      </Stack>
    </LabPage>
  );
}
