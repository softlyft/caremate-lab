import { Button, Group, Select, Stack, Text } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import type { DiagnosticReport, Invoice, ServiceRequest, Specimen } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import { type JSX, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { listInvoices, listReports, listSpecimens, listVerification, listWork, orderBalance } from './api';
import { LabError, LabPage } from './LabPage';
import {
  formatMoney,
  specimenAccession,
  specimenState,
  SPECIMEN_STATES,
  testFacts,
  TEST_STATES,
  choiceLabel,
} from './model';

export function SpecimensPage(): JSX.Element {
  const medplum = useMedplum();
  const [specimens, setSpecimens] = useState<Specimen[]>([]);
  const [filter, setFilter] = useState('pending');
  const [error, setError] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    try {
      setSpecimens(await listSpecimens(medplum));
      setError(undefined);
    } catch (loadError) {
      setError(normalizeErrorString(loadError));
    }
  }, [medplum]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = specimens.filter((specimen) => {
    const status = specimenState(specimen);
    if (filter === 'pending') {
      return status === 'collected' || status === 'received';
    }
    if (filter === 'all') {
      return true;
    }
    return status === filter;
  });

  return (
    <LabPage title="Specimens">
      <LabError error={error} />
      <Select
        label="Show"
        mb="md"
        data={[
          { value: 'pending', label: 'Waiting to be received or accepted' },
          { value: 'all', label: 'All recent specimens' },
          ...SPECIMEN_STATES.map((state) => ({ value: state.code, label: state.label })),
        ]}
        value={filter}
        onChange={(value) => setFilter(value ?? 'pending')}
      />
      <Stack>
        {visible.length === 0 && <Text c="dimmed">No specimens in this view.</Text>}
        {visible.map((specimen) => (
          <SpecimenLink key={specimen.id} specimen={specimen} />
        ))}
      </Stack>
    </LabPage>
  );
}

function SpecimenLink({ specimen }: { specimen: Specimen }): JSX.Element {
  const medplum = useMedplum();
  const [href, setHref] = useState<string>();
  useEffect(() => {
    const testId = specimen.request?.[0]?.reference?.split('/')[1];
    if (!testId) {
      return;
    }
    let active = true;
    void medplum.readResource('ServiceRequest', testId).then((test) => {
      const orderId = test.basedOn?.[0]?.reference?.split('/')[1];
      if (active && orderId) {
        setHref(`/lab/orders/${orderId}`);
      }
    });
    return () => {
      active = false;
    };
  }, [medplum, specimen]);

  const content = `${specimenAccession(specimen) || 'Specimen'} · ${specimen.subject?.display ?? specimen.type?.text ?? 'Specimen'} · ${choiceLabel(SPECIMEN_STATES, specimenState(specimen))}`;
  return href ? <Text component={Link} to={href}>{content}</Text> : <Text>{content}</Text>;
}

export function WorklistsPage(): JSX.Element {
  return <TestQueue title="Worklists" loader={listWork} empty="No tests are waiting on a bench." />;
}

export function ResultsPage(): JSX.Element {
  return (
    <TestQueue
      title="Results awaiting verification"
      loader={listVerification}
      empty="No results are waiting for verification."
    />
  );
}

function TestQueue({
  title,
  loader,
  empty,
}: {
  title: string;
  loader: (medplum: ReturnType<typeof useMedplum>) => Promise<ServiceRequest[]>;
  empty: string;
}): JSX.Element {
  const medplum = useMedplum();
  const [tests, setTests] = useState<ServiceRequest[]>([]);
  const [department, setDepartment] = useState('all');
  const [error, setError] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    try {
      setTests(await loader(medplum));
      setError(undefined);
    } catch (loadError) {
      setError(normalizeErrorString(loadError));
    }
  }, [loader, medplum]);

  useEffect(() => {
    void load();
  }, [load]);

  const departments = [...new Set(tests.map((test) => testFacts(test).department).filter(Boolean))];
  const visible = tests.filter((test) => department === 'all' || testFacts(test).department === department);

  return (
    <LabPage title={title}>
      <LabError error={error} />
      <Select
        label="Department"
        mb="md"
        data={[{ value: 'all', label: 'All departments' }, ...departments.map((item) => ({ value: item, label: item }))]}
        value={department}
        onChange={(value) => setDepartment(value ?? 'all')}
      />
      <Stack>
        {visible.length === 0 && <Text c="dimmed">{empty}</Text>}
        {visible.map((test) => {
          const orderId = test.basedOn?.[0]?.reference?.split('/')[1];
          const facts = testFacts(test);
          const content = `${test.code?.text ?? 'Test'} · ${test.subject?.display ?? 'Patient'} · ${facts.department || 'Department'} · ${choiceLabel(TEST_STATES, facts.status)}`;
          return orderId ? (
            <Text key={test.id} component={Link} to={`/lab/orders/${orderId}`}>
              {content}
            </Text>
          ) : (
            <Text key={test.id}>{content}</Text>
          );
        })}
      </Stack>
    </LabPage>
  );
}

export function ReportsPage(): JSX.Element {
  const medplum = useMedplum();
  const [reports, setReports] = useState<DiagnosticReport[]>([]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void listReports(medplum)
      .then(setReports)
      .catch((loadError: unknown) => setError(normalizeErrorString(loadError)));
  }, [medplum]);

  return (
    <LabPage title="Reports">
      <LabError error={error} />
      <Stack>
        {reports.length === 0 && <Text c="dimmed">No released reports.</Text>}
        {reports.map((report) => (
          <Text key={report.id} component={Link} to={`/lab/reports/${report.id}`}>
            {report.subject?.display ?? 'Patient'} · {report.status} · {report.issued ? new Date(report.issued).toLocaleString() : 'Unissued'}
          </Text>
        ))}
      </Stack>
    </LabPage>
  );
}

export function ReportPage(): JSX.Element {
  const medplum = useMedplum();
  const { reportId = '' } = useParams();
  const [html, setHtml] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    void medplum
      .readResource('DiagnosticReport', reportId)
      .then((report) => {
        const attachment = report.presentedForm?.[report.presentedForm.length - 1];
        if (!attachment?.data) {
          setHtml('<p>This report has no released copy.</p>');
          return;
        }
        const bytes = Uint8Array.from(atob(attachment.data), (char) => char.charCodeAt(0));
        setHtml(new TextDecoder().decode(bytes));
      })
      .catch((loadError: unknown) => setError(normalizeErrorString(loadError)));
  }, [medplum, reportId]);

  return (
    <LabPage
      title="Laboratory report"
      action={
        <Button variant="default" onClick={() => window.print()}>
          Print
        </Button>
      }
    >
      <LabError error={error} />
      <iframe title="Laboratory report" srcDoc={html} style={{ width: '100%', minHeight: '70vh', border: 0, background: 'white' }} />
    </LabPage>
  );
}

export function PaymentsPage(): JSX.Element {
  const medplum = useMedplum();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [orders, setOrders] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();

  useEffect(() => {
    void (async () => {
      try {
        const loaded = await listInvoices(medplum);
        setInvoices(loaded);
        const links: Record<string, string> = {};
        for (const invoice of loaded) {
          const number = invoice.identifier?.find((item) => item.system === 'urn:caremate:lab:order-number')?.value;
          if (!number) {
            continue;
          }
          const found = await medplum.searchResources('ServiceRequest', {
            identifier: `urn:caremate:lab:order-number|${number}`,
            category: 'urn:caremate:lab:role|order',
            _count: '1',
          });
          if (found[0]?.id) {
            links[invoice.id ?? number] = found[0].id;
          }
        }
        setOrders(links);
      } catch (loadError) {
        setError(normalizeErrorString(loadError));
      }
    })();
  }, [medplum]);

  return (
    <LabPage title="Payments">
      <LabError error={error} />
      <Stack>
        {invoices.length === 0 && <Text c="dimmed">No invoices yet.</Text>}
        {invoices.map((invoice) => {
          const money = orderBalance(invoice);
          const orderId = invoice.id ? orders[invoice.id] : undefined;
          const content = `${invoice.identifier?.[0]?.value ?? 'Invoice'} · ${invoice.subject?.display ?? 'Patient'} · Balance ${formatMoney(money.balance, money.currency)} · ${invoice.status ?? 'issued'}`;
          return orderId ? (
            <Text key={invoice.id} component={Link} to={`/lab/orders/${orderId}`}>
              {content}
            </Text>
          ) : (
            <Group key={invoice.id}>
              <Text>{content}</Text>
            </Group>
          );
        })}
      </Stack>
    </LabPage>
  );
}
