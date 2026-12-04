import { Button, Checkbox, Group, Select, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { type JSX, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { loadCatalogue, loadFacility, patientName, placeOrder, pricedSelection, searchPatients } from './api';
import { LabError, LabPage } from './LabPage';
import { formatMoney, ORDER_SOURCES, type CatalogueDraft, type OrderSource } from './model';

export function NewOrderPage(): JSX.Element {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [catalogue, setCatalogue] = useState<CatalogueDraft[]>([]);
  const [currency, setCurrency] = useState('NGN');
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Patient[]>([]);
  const [patient, setPatient] = useState<Patient>();
  const [source, setSource] = useState<OrderSource>('walk-in');
  const [referral, setReferral] = useState('');
  const [priority, setPriority] = useState<'routine' | 'urgent' | 'stat'>('routine');
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [items, facility] = await Promise.all([loadCatalogue(medplum), loadFacility(medplum)]);
        const patientId = params.get('patient');
        const selectedPatient = patientId ? await medplum.readResource('Patient', patientId) : undefined;
        if (!active) {
          return;
        }
        setCatalogue(items.filter((item) => item.active));
        setCurrency(facility.currency);
        setPatient(selectedPatient);
      } catch (loadError) {
        if (active) {
          setError(normalizeErrorString(loadError));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [medplum, params]);

  const price = pricedSelection(catalogue, selected, currency);

  return (
    <LabPage title="New order">
      <LabError error={error} />
      <Stack>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void searchPatients(medplum, query)
              .then(setMatches)
              .catch((searchError: unknown) => setError(normalizeErrorString(searchError)));
          }}
        >
          <Group align="flex-end">
            <TextInput
              label="Find patient"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              style={{ flex: 1 }}
            />
            <Button type="submit" variant="default">
              Search
            </Button>
            <Button variant="default" onClick={() => void navigate('/onboarding')}>
              Register
            </Button>
          </Group>
        </form>
        {matches.map((match) => (
          <Button key={match.id} variant={match.id === patient?.id ? 'filled' : 'default'} onClick={() => setPatient(match)}>
            {patientName(match)}
          </Button>
        ))}
        {patient && <Text fw={600}>Patient: {patientName(patient)}</Text>}
        <Select
          label="Source"
          data={ORDER_SOURCES.map((item) => ({ value: item.code, label: item.label }))}
          value={source}
          onChange={(value) => setSource((value as OrderSource) || 'walk-in')}
        />
        {source !== 'walk-in' && (
          <TextInput
            label="Referral source"
            description="Clinician, clinic, hospital, or corporate client. This is not the patient's managing organisation."
            required
            value={referral}
            onChange={(event) => setReferral(event.currentTarget.value)}
          />
        )}
        <Select
          label="Priority"
          data={[
            { value: 'routine', label: 'Routine' },
            { value: 'urgent', label: 'Urgent' },
            { value: 'stat', label: 'STAT' },
          ]}
          value={priority}
          onChange={(value) => setPriority(value === 'urgent' || value === 'stat' ? value : 'routine')}
        />
        <Textarea label="Clinical note" value={note} onChange={(event) => setNote(event.currentTarget.value)} />
        <Checkbox.Group label="Tests and panels" value={selected} onChange={setSelected}>
          <Stack gap="xs" mt="xs">
            {catalogue.length === 0 && <Text c="dimmed">Add tests in the catalogue first.</Text>}
            {catalogue.map((item) => (
              <Checkbox
                key={item.id}
                value={item.id}
                label={`${item.code} · ${item.name}${item.kind === 'panel' ? ' (panel)' : ''} · ${formatMoney(Number(item.price) || 0, currency)}`}
              />
            ))}
          </Stack>
        </Checkbox.Group>
        <Text fw={600}>Charge {formatMoney(price.total, currency)}</Text>
        <Group justify="flex-end">
          <Button
            loading={saving}
            onClick={() => {
              if (!patient) {
                setError('Choose a patient.');
                return;
              }
              setSaving(true);
              void placeOrder(medplum, {
                patient,
                source,
                referral,
                note,
                priority,
                catalogue,
                selectedIds: selected,
                currency,
              })
                .then((order) => navigate(`/lab/orders/${order.id}`))
                .catch((saveError: unknown) => setError(normalizeErrorString(saveError)))
                .finally(() => setSaving(false));
            }}
          >
            Place order
          </Button>
        </Group>
      </Stack>
    </LabPage>
  );
}
