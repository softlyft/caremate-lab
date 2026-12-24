import { Button, Checkbox, Group, Select, Stack, Text, TextInput } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react';
import { type JSX, useCallback, useEffect, useState } from 'react';
import { loadCatalogue, loadFacility, saveCatalogueItem } from './api';
import { useLabAccess } from './LabAccess';
import { LabError, LabPage } from './LabPage';
import { emptyCatalogueDraft, formatMoney, priceAmount, type CatalogueDraft } from './model';

export function CataloguePage(): JSX.Element {
  const medplum = useMedplum();
  const access = useLabAccess();
  const [items, setItems] = useState<CatalogueDraft[]>([]);
  const [draft, setDraft] = useState<CatalogueDraft>(emptyCatalogueDraft);
  const [currency, setCurrency] = useState('NGN');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    const [catalogue, facility] = await Promise.all([loadCatalogue(medplum), loadFacility(medplum)]);
    setItems(catalogue);
    setCurrency(facility.currency);
  }, [medplum]);

  useEffect(() => {
    void load().catch((loadError: unknown) => setError(normalizeErrorString(loadError)));
  }, [load]);

  const tests = items.filter((item) => item.kind === 'test' && item.active && item.id && item.id !== draft.id);

  return (
    <LabPage title="Test catalogue">
      <Text c="dimmed" size="sm" mb="md">
        Tests and panels keep a version when the price, unit, reference interval, specimen, or panel members change.
        Currency is {currency}, set under Administration.
      </Text>
      <LabError error={error} />
      <Group align="flex-start" grow>
        <Stack>
          {items.length === 0 && <Text c="dimmed">No tests yet.</Text>}
          {items.map((item) => (
            <Button
              key={item.id}
              variant={item.id === draft.id ? 'filled' : 'default'}
              justify="space-between"
              onClick={() => setDraft(item)}
            >
              <span>
                {item.code} · {item.name}
              </span>
              <span>
                {item.kind === 'panel' ? 'Panel' : item.department} · {formatMoney(priceAmount(item.price), currency)}
                {item.active ? '' : ' · Retired'}
              </span>
            </Button>
          ))}
          {access.can('editCatalogue') && (
            <Button variant="default" onClick={() => setDraft(emptyCatalogueDraft)}>
              New test or panel
            </Button>
          )}
        </Stack>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSaving(true);
            void saveCatalogueItem(medplum, draft, currency)
              .then(async (saved) => {
                setDraft(saved);
                await load();
                setError(undefined);
              })
              .catch((saveError: unknown) => setError(normalizeErrorString(saveError)))
              .finally(() => setSaving(false));
          }}
        >
          <Stack>
            <Group grow>
              <TextInput
                label="Code"
                required
                value={draft.code}
                onChange={(event) => setDraft({ ...draft, code: event.currentTarget.value })}
              />
              <TextInput
                label="Name"
                required
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
              />
            </Group>
            <Select
              label="Kind"
              data={[
                { value: 'test', label: 'Test' },
                { value: 'panel', label: 'Panel' },
              ]}
              value={draft.kind}
              onChange={(value) => setDraft({ ...draft, kind: value === 'panel' ? 'panel' : 'test' })}
            />
            {draft.kind === 'test' ? (
              <>
                <TextInput
                  label="Department"
                  required
                  value={draft.department}
                  onChange={(event) => setDraft({ ...draft, department: event.currentTarget.value })}
                />
                <Group grow>
                  <TextInput
                    label="Specimen"
                    value={draft.specimenType}
                    onChange={(event) => setDraft({ ...draft, specimenType: event.currentTarget.value })}
                  />
                  <TextInput
                    label="Container"
                    value={draft.container}
                    onChange={(event) => setDraft({ ...draft, container: event.currentTarget.value })}
                  />
                </Group>
                <TextInput
                  label="Method"
                  value={draft.method}
                  onChange={(event) => setDraft({ ...draft, method: event.currentTarget.value })}
                />
                <Group grow>
                  <TextInput
                    label="Unit"
                    value={draft.unit}
                    onChange={(event) => setDraft({ ...draft, unit: event.currentTarget.value })}
                  />
                  <TextInput
                    label="Reference interval"
                    value={draft.referenceText}
                    onChange={(event) => setDraft({ ...draft, referenceText: event.currentTarget.value })}
                  />
                </Group>
                <Select
                  label="Result"
                  data={[
                    { value: 'quantitative', label: 'Numeric' },
                    { value: 'qualitative', label: 'Qualitative' },
                    { value: 'narrative', label: 'Narrative' },
                  ]}
                  value={draft.resultKind}
                  onChange={(value) =>
                    setDraft({
                      ...draft,
                      resultKind: value === 'qualitative' || value === 'narrative' ? value : 'quantitative',
                    })
                  }
                />
              </>
            ) : (
              <Checkbox.Group
                label="Tests in this panel"
                value={draft.members}
                onChange={(members) => setDraft({ ...draft, members })}
              >
                <Stack gap="xs" mt="xs">
                  {tests.map((item) => (
                    <Checkbox key={item.id} value={item.id} label={`${item.code} · ${item.name}`} />
                  ))}
                </Stack>
              </Checkbox.Group>
            )}
            <Group grow>
              <TextInput
                label="Turnaround target (minutes)"
                value={draft.tatMinutes}
                onChange={(event) => setDraft({ ...draft, tatMinutes: event.currentTarget.value })}
              />
              <TextInput
                label={`Price (${currency})`}
                value={draft.price}
                onChange={(event) => setDraft({ ...draft, price: event.currentTarget.value })}
              />
            </Group>
            <Text size="xs" c="dimmed">
              A panel with a price is charged once. Leave the panel price blank to charge each included test.
            </Text>
            <Checkbox
              label="Active"
              checked={draft.active}
              onChange={(event) => setDraft({ ...draft, active: event.currentTarget.checked })}
            />
            {access.can('editCatalogue') && (
              <Group justify="flex-end">
                <Button type="submit" loading={saving}>
                  Save catalogue item
                </Button>
              </Group>
            )}
          </Stack>
        </form>
      </Group>
    </LabPage>
  );
}
