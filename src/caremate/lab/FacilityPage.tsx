import { Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react';
import { type JSX, useEffect, useState } from 'react';
import { loadFacility, saveFacility, type FacilityProfile } from './api';
import { LabError, LabPage } from './LabPage';

const empty: FacilityProfile = { name: '', phone: '', street: '', city: '', currency: 'NGN' };

export function FacilityPage(): JSX.Element {
  const medplum = useMedplum();
  const [draft, setDraft] = useState<FacilityProfile>(empty);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void loadFacility(medplum)
      .then(setDraft)
      .catch((loadError: unknown) => setError(normalizeErrorString(loadError)));
  }, [medplum]);

  return (
    <LabPage title="Administration">
      <Text c="dimmed" size="sm" mb="md">
        Staff sign in through the laboratory project. Access stays on the server. This page stores the facility name,
        contact details, and currency used on orders and reports.
      </Text>
      <LabError error={error} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setSaving(true);
          void saveFacility(medplum, draft)
            .then((saved) => {
              setDraft(saved);
              setError(undefined);
            })
            .catch((saveError: unknown) => setError(normalizeErrorString(saveError)))
            .finally(() => setSaving(false));
        }}
      >
        <Stack>
          <TextInput label="Facility name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })} />
          <TextInput label="Phone" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.currentTarget.value })} />
          <Group grow>
            <TextInput label="Street" value={draft.street} onChange={(event) => setDraft({ ...draft, street: event.currentTarget.value })} />
            <TextInput label="City" value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.currentTarget.value })} />
          </Group>
          <TextInput
            label="Currency"
            description="ISO currency code, for example NGN."
            value={draft.currency}
            onChange={(event) => setDraft({ ...draft, currency: event.currentTarget.value.toUpperCase() })}
          />
          <Group justify="flex-end">
            <Button type="submit" loading={saving}>
              Save facility
            </Button>
          </Group>
        </Stack>
      </form>
    </LabPage>
  );
}
