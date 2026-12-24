import { Button, Checkbox, Group, Stack, Text, TextInput } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import { useMedplum, useMedplumProfile } from '@medplum/react';
import { type JSX, useEffect, useState } from 'react';
import { LAB_ROLES, type LabRole } from './access';
import { findLabWorkflowBot, installLabWorkflowBot, listStaff, saveStaffRoles, type StaffMember } from './accessApi';
import { loadFacility, saveFacility, type FacilityProfile } from './api';
import { useLabAccess } from './LabAccess';
import { LabError, LabPage } from './LabPage';

const empty: FacilityProfile = { name: '', phone: '', street: '', city: '', currency: 'NGN' };

export function FacilityPage(): JSX.Element {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const access = useLabAccess();
  const [draft, setDraft] = useState<FacilityProfile>(empty);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [savingStaff, setSavingStaff] = useState<string>();
  const [botReady, setBotReady] = useState(false);
  const [installing, setInstalling] = useState(false);

  const loadStaff = async (): Promise<void> => {
    setStaff(await listStaff(medplum));
  };

  useEffect(() => {
    void loadFacility(medplum)
      .then(setDraft)
      .catch((loadError: unknown) => setError(normalizeErrorString(loadError)));
    if (access.can('assignRoles')) {
      void loadStaff().catch((loadError: unknown) => setError(normalizeErrorString(loadError)));
      void findLabWorkflowBot(medplum)
        .then((bot) => setBotReady(Boolean(bot?.id)))
        .catch((loadError: unknown) => setError(normalizeErrorString(loadError)));
    }
  }, [medplum, access.can('assignRoles')]);

  return (
    <LabPage title="Administration">
      <Text c="dimmed" size="sm" mb="md">
        Staff sign in through the laboratory project. Roles replace the project default access on the server. This page
        also stores the facility name, contact details, and currency used on orders and reports.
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

      {access.can('assignRoles') && (
        <Stack mt="xl" gap="lg">
          <Text fw={600}>Workflow controls</Text>
          <Text size="sm" c="dimmed">
            Result entry, specimen collection, and report release are checked on the server after roles are assigned.
            A super administrator must enable bots and transaction bundles on this project.
            {botReady ? ' The laboratory workflow bot is installed.' : ' Install the workflow bot before assigning roles.'}
          </Text>
          <Group>
            <Button
              variant="default"
              loading={installing}
              onClick={() => {
                setInstalling(true);
                void installLabWorkflowBot(medplum)
                  .then(() => {
                    setBotReady(true);
                    setError(undefined);
                  })
                  .catch((saveError: unknown) => setError(normalizeErrorString(saveError)))
                  .finally(() => setInstalling(false));
              }}
            >
              {botReady ? 'Update workflow bot' : 'Install workflow bot'}
            </Button>
          </Group>
          <Text fw={600}>Staff roles</Text>
          <Text size="sm" c="dimmed">
            Invite staff in the project admin, then assign one or more roles here. A person can hold more than one role.
            Saving writes the matching access policy onto that membership.
          </Text>
          {staff.length === 0 && <Text c="dimmed">No practitioners found.</Text>}
          {staff.map((member) => (
            <StaffRoles
              key={member.practitionerId}
              member={member}
              busy={savingStaff === member.practitionerId}
              onSave={(roles) => {
                setSavingStaff(member.practitionerId);
                void saveStaffRoles(medplum, member.practitionerId, roles, profile?.id)
                  .then(async () => {
                    await loadStaff();
                    setError(undefined);
                  })
                  .catch((saveError: unknown) => setError(normalizeErrorString(saveError)))
                  .finally(() => setSavingStaff(undefined));
              }}
            />
          ))}
        </Stack>
      )}
    </LabPage>
  );
}

function StaffRoles({
  member,
  busy,
  onSave,
}: {
  member: StaffMember;
  busy: boolean;
  onSave: (roles: LabRole[]) => void;
}): JSX.Element {
  const [roles, setRoles] = useState<LabRole[]>(member.roles);
  useEffect(() => {
    setRoles(member.roles);
  }, [member.roles]);

  return (
    <Stack gap="xs">
      <Text fw={600}>{member.name}</Text>
      <Text size="sm" c="dimmed">
        {member.roles.length > 0 ? member.roles.join(', ') : 'No laboratory roles assigned'}
        {member.policyName ? ` · ${member.policyName}` : ''}
      </Text>
      <Group>
        {LAB_ROLES.map((role) => (
          <Checkbox
            key={role.code}
            label={role.label}
            checked={roles.includes(role.code)}
            onChange={(event) => {
              const checked = event.currentTarget.checked;
              setRoles((current) => (checked ? [...current, role.code] : current.filter((item) => item !== role.code)));
            }}
          />
        ))}
      </Group>
      <Group>
        <Button size="xs" loading={busy} onClick={() => onSave(roles)}>
          Save roles
        </Button>
      </Group>
    </Stack>
  );
}
