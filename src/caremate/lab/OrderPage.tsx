import { Button, Group, Select, Stack, Table, Text, Textarea, TextInput } from '@mantine/core';
import { formatHumanName, getReferenceString, normalizeErrorString } from '@medplum/core';
import type { Practitioner, PractitionerRole, Reference, ServiceRequest } from '@medplum/fhirtypes';
import { Loading, useMedplum, useMedplumProfile } from '@medplum/react';
import { type JSX, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AccessionLabel } from './AccessionLabel';
import {
  acceptedSpecimen,
  cancelOrder,
  changeSpecimen,
  collectSpecimens,
  loadFacility,
  loadOrder,
  observationFor,
  orderBalance,
  patientName,
  paymentRecords,
  recordPayment,
  releaseOrderReport,
  saveResult,
  submitResult,
  verifyResult,
  voidInvoicePayment,
  type FacilityProfile,
  type OrderWorkspace,
} from './api';
import { useLabAccess } from './LabAccess';
import { LabError, LabPage } from './LabPage';
import {
  choiceLabel,
  formatMoney,
  observationFlag,
  observationValueText,
  ORDER_SOURCES,
  ORDER_STATES,
  orderFacts,
  PAYMENT_METHODS,
  RESULT_FLAGS,
  SPECIMEN_STATES,
  specimenAccession,
  specimenState,
  suggestFlag,
  TEST_STATES,
  testFacts,
  type ResultFlag,
} from './model';

export function OrderPage(): JSX.Element {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const access = useLabAccess();
  const navigate = useNavigate();
  const { orderId = '' } = useParams();
  const [workspace, setWorkspace] = useState<OrderWorkspace>();
  const [facility, setFacility] = useState<FacilityProfile>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    const [next, profileFacility] = await Promise.all([loadOrder(medplum, orderId), loadFacility(medplum)]);
    setWorkspace(next);
    setFacility(profileFacility);
  }, [medplum, orderId]);

  useEffect(() => {
    void load().catch((loadError: unknown) => setError(normalizeErrorString(loadError)));
  }, [load]);

  const run = (action: () => Promise<unknown>, reload = true): void => {
    setBusy(true);
    void action()
      .then(async () => {
        setError(undefined);
        if (reload) {
          await load();
        }
      })
      .catch((actionError: unknown) => setError(normalizeErrorString(actionError)))
      .finally(() => setBusy(false));
  };

  const actor = actorReference(profile);
  const facts = workspace ? orderFacts(workspace.order) : undefined;
  const money = orderBalance(workspace?.invoice);
  const open = facts?.status !== 'cancelled';

  return (
    <LabPage title={facts?.number ?? 'Order'}>
      <LabError error={error} />
      {!workspace && !error && <Loading />}
      {workspace && facts && (
        <Stack gap="xl">
          <Stack gap={4}>
            <Text>
              <Link to={`/Patient/${workspace.patient?.id}`}>{patientName(workspace.patient, workspace.order.subject?.display)}</Link>
              {' · '}
              {choiceLabel(ORDER_SOURCES, facts.source)} · {choiceLabel(ORDER_STATES, facts.status)} ·{' '}
              {workspace.order.priority ?? 'routine'}
            </Text>
            {facts.referral && <Text size="sm">Referral: {facts.referral}</Text>}
            {workspace.order.note?.[0]?.text && <Text size="sm">Note: {workspace.order.note[0].text}</Text>}
            {open && facts.status !== 'completed' && access.can('cancelOrder') && (
              <Group>
                <Button
                  color="red"
                  variant="default"
                  loading={busy}
                  onClick={() => {
                    if (window.confirm('Cancel this order? Collected specimens and payments stay on record.')) {
                      run(async () => {
                        await cancelOrder(medplum, workspace);
                        await navigate('/lab/orders');
                      }, false);
                    }
                  }}
                >
                  Cancel order
                </Button>
              </Group>
            )}
            {!open && (
              <Text size="sm" c="dimmed">
                This order is cancelled. Collection, results, and payments stay closed.
              </Text>
            )}
          </Stack>

          <section>
            <Text fw={600} mb="xs">
              Tests
            </Text>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Test</Table.Th>
                  <Table.Th>Department</Table.Th>
                  <Table.Th>Specimen</Table.Th>
                  <Table.Th>Status</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {workspace.tests.map((test) => {
                  const details = testFacts(test);
                  return (
                    <Table.Tr key={test.id}>
                      <Table.Td>{test.code?.text}</Table.Td>
                      <Table.Td>{details.department}</Table.Td>
                      <Table.Td>{details.specimenType || '—'}</Table.Td>
                      <Table.Td>{choiceLabel(TEST_STATES, details.status)}</Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </section>

          {workspace.invoice && (
            <PaymentSection
              total={money.total}
              paid={money.paid}
              balance={money.balance}
              currency={money.currency}
              records={paymentRecords(workspace.invoice)}
              busy={busy}
              canPay={open && access.can('recordPayment')}
              canVoid={open && access.can('voidPayment')}
              onPay={(method, amount, reference) =>
                run(() => recordPayment(medplum, workspace.invoice!, { method, amount, reference }))
              }
              onVoid={(paymentId, reason) => run(() => voidInvoicePayment(medplum, workspace.invoice!, paymentId, reason))}
            />
          )}

          <section>
            <Group justify="space-between" mb="xs">
              <Text fw={600}>Specimens</Text>
              {open && access.can('collectSpecimen') && (
                <Button variant="default" loading={busy} onClick={() => run(() => collectSpecimens(medplum, workspace, actor))}>
                  Collect remaining
                </Button>
              )}
            </Group>
            <Text size="sm" c="dimmed" mb="sm">
              Each specimen type gets its own accession. Receive it, then accept it or reject it with a reason.
            </Text>
            <Stack>
              {workspace.specimens.map((specimen) => {
                const status = specimenState(specimen);
                const accession = specimenAccession(specimen);
                return (
                  <Stack key={specimen.id} gap="xs">
                    <Text>
                      {accession} · {specimen.type?.text ?? 'Specimen'} · {choiceLabel(SPECIMEN_STATES, status)}
                    </Text>
                    {accession && (
                      <AccessionLabel
                        accession={accession}
                        patient={patientName(workspace.patient, workspace.order.subject?.display)}
                        specimenType={specimen.type?.text ?? ''}
                        orderNumber={facts.number ?? ''}
                      />
                    )}
                    <Group>
                      {open && status === 'collected' && access.can('receiveSpecimen') && (
                        <Button loading={busy} onClick={() => run(() => changeSpecimen(medplum, workspace, specimen.id!, 'received'))}>
                          Mark received
                        </Button>
                      )}
                      {open && status === 'received' && access.can('receiveSpecimen') && (
                        <>
                          <Button loading={busy} onClick={() => run(() => changeSpecimen(medplum, workspace, specimen.id!, 'accepted'))}>
                            Accept
                          </Button>
                          <RejectButton busy={busy} onReject={(reason) => run(() => changeSpecimen(medplum, workspace, specimen.id!, 'rejected', reason))} />
                        </>
                      )}
                      {open && status === 'accepted' && access.can('processSpecimen') && (
                        <Button variant="default" loading={busy} onClick={() => run(() => changeSpecimen(medplum, workspace, specimen.id!, 'processing'))}>
                          Start processing
                        </Button>
                      )}
                      {open && status === 'processing' && access.can('processSpecimen') && (
                        <Button variant="default" loading={busy} onClick={() => run(() => changeSpecimen(medplum, workspace, specimen.id!, 'stored'))}>
                          Store
                        </Button>
                      )}
                      {open && status === 'stored' && access.can('processSpecimen') && (
                        <Button
                          variant="default"
                          loading={busy}
                          onClick={() => {
                            const reason = window.prompt('Disposal note') ?? '';
                            if (reason.trim()) {
                              run(() => changeSpecimen(medplum, workspace, specimen.id!, 'disposed', reason));
                            }
                          }}
                        >
                          Dispose
                        </Button>
                      )}
                    </Group>
                  </Stack>
                );
              })}
            </Stack>
          </section>

          <section>
            <Text fw={600} mb="xs">
              Results
            </Text>
            <Stack>
              {workspace.tests.map((test) => (
                <ResultEditor
                  key={test.id}
                  test={test}
                  workspace={workspace}
                  busy={busy}
                  open={open}
                  canEnter={access.can('enterResult')}
                  canVerify={access.can('verifyResult')}
                  onSave={(draft, reason) => run(() => saveResult(medplum, workspace, test, draft, actor, reason))}
                  onSubmit={() => run(() => submitResult(medplum, workspace, test))}
                  onVerify={() => run(() => verifyResult(medplum, workspace, test, actor))}
                />
              ))}
            </Stack>
          </section>

          <ReleaseSection
            workspace={workspace}
            busy={busy}
            open={open}
            canRelease={access.can('releaseReport')}
            onRelease={(reason) =>
              run(() => releaseOrderReport(medplum, workspace, actor, actor?.display ?? 'Laboratory staff', facility ?? { name: 'Laboratory', phone: '', street: '', city: '', currency: money.currency }, reason))
            }
          />
        </Stack>
      )}
    </LabPage>
  );
}

function PaymentSection({
  total,
  paid,
  balance,
  currency,
  records,
  busy,
  canPay,
  canVoid,
  onPay,
  onVoid,
}: {
  total: number;
  paid: number;
  balance: number;
  currency: string;
  records: ReturnType<typeof paymentRecords>;
  busy: boolean;
  canPay: boolean;
  canVoid: boolean;
  onPay: (method: string, amount: number, reference: string) => void;
  onVoid: (paymentId: string, reason: string) => void;
}): JSX.Element {
  const [method, setMethod] = useState('cash');
  const [other, setOther] = useState('');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  return (
    <section>
      <Text fw={600}>Payment</Text>
      <Text size="sm" mb="xs">
        Total {formatMoney(total, currency)} · Paid {formatMoney(paid, currency)} · Balance {formatMoney(balance, currency)}
      </Text>
      <Stack gap="xs" mb="sm">
        {records.map((record) => (
          <Group key={record.id} justify="space-between">
            <Text size="sm">
              {record.method} · {formatMoney(record.amount, record.currency)}
              {record.reference ? ` · ${record.reference}` : ''}
              {record.voided ? ` · Voided (${record.voidReason ?? ''})` : ''}
            </Text>
            {!record.voided && canVoid && (
              <Button
                size="xs"
                variant="default"
                loading={busy}
                onClick={() => {
                  const reason = window.prompt('Reason for voiding this payment') ?? '';
                  if (reason.trim()) {
                    onVoid(record.id, reason);
                  }
                }}
              >
                Void
              </Button>
            )}
          </Group>
        ))}
      </Stack>
      {balance > 0 && canPay && (
        <Group align="flex-end">
          <Select
            label="Method"
            data={[...PAYMENT_METHODS.map((item) => ({ value: item.code, label: item.label })), { value: 'other', label: 'Other' }]}
            value={method}
            onChange={(value) => setMethod(value ?? 'cash')}
          />
          {method === 'other' && <TextInput label="Other method" value={other} onChange={(event) => setOther(event.currentTarget.value)} />}
          <TextInput label="Amount" value={amount} onChange={(event) => setAmount(event.currentTarget.value)} />
          <TextInput label="Reference" value={reference} onChange={(event) => setReference(event.currentTarget.value)} />
          <Button
            loading={busy}
            onClick={() => onPay(method === 'other' ? other : choiceLabel(PAYMENT_METHODS, method), Number(amount), reference)}
          >
            Record payment
          </Button>
        </Group>
      )}
    </section>
  );
}

function RejectButton({ busy, onReject }: { busy: boolean; onReject: (reason: string) => void }): JSX.Element {
  const [reason, setReason] = useState('');
  return (
    <Group align="flex-end">
      <TextInput label="Rejection reason" value={reason} onChange={(event) => setReason(event.currentTarget.value)} />
      <Button color="red" variant="default" loading={busy} onClick={() => onReject(reason)}>
        Reject
      </Button>
    </Group>
  );
}

function ResultEditor({
  test,
  workspace,
  busy,
  open,
  canEnter,
  canVerify,
  onSave,
  onSubmit,
  onVerify,
}: {
  test: ServiceRequest;
  workspace: OrderWorkspace;
  busy: boolean;
  open: boolean;
  canEnter: boolean;
  canVerify: boolean;
  onSave: (draft: { value: string; flag: ResultFlag; comment: string }, reason?: string) => void;
  onSubmit: () => void;
  onVerify: () => void;
}): JSX.Element {
  const facts = testFacts(test);
  const observation = test.id ? observationFor(workspace.observations, test.id) : undefined;
  const specimen = test.id ? acceptedSpecimen(workspace.specimens, test.id) : undefined;
  const [value, setValue] = useState(observationValueText(observation));
  const [flag, setFlag] = useState<ResultFlag>(observation ? observationFlag(observation) : 'normal');
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  const locked = observation?.status === 'final' || observation?.status === 'corrected' || observation?.status === 'amended';

  return (
    <Stack gap="xs">
      <Text fw={600}>
        {test.code?.text} · {choiceLabel(TEST_STATES, facts.status)}
      </Text>
      {open && !specimen && facts.status !== 'cancelled' && (
        <Text size="sm" c="dimmed">
          Accept the specimen before entering this result.
        </Text>
      )}
      {facts.referenceText && (
        <Text size="sm" c="dimmed">
          Reference {facts.referenceText}
          {facts.unit ? ` ${facts.unit}` : ''}
        </Text>
      )}
      {observation && (
        <Text size="sm">
          Current: {observationValueText(observation)} {facts.unit} · {choiceLabel(RESULT_FLAGS, observationFlag(observation))}
        </Text>
      )}
      {open && canEnter && specimen && facts.status !== 'cancelled' && (
        <Group align="flex-end">
          <TextInput
            label={facts.resultKind === 'quantitative' ? 'Numeric result' : 'Result'}
            value={value}
            onChange={(event) => {
              const next = event.currentTarget.value;
              setValue(next);
              const suggested = facts.resultKind === 'quantitative' ? suggestFlag(next, facts.referenceText) : undefined;
              if (suggested) {
                setFlag(suggested);
              }
            }}
          />
          <Select
            label="Flag"
            data={RESULT_FLAGS.map((item) => ({ value: item.code, label: item.label }))}
            value={flag}
            onChange={(next) => setFlag((next as ResultFlag) || 'normal')}
          />
          <TextInput label="Comment" value={comment} onChange={(event) => setComment(event.currentTarget.value)} />
          {locked && <TextInput label="Correction reason" value={reason} onChange={(event) => setReason(event.currentTarget.value)} />}
          <Button loading={busy} onClick={() => onSave({ value, flag, comment }, reason)}>
            {locked ? 'Correct result' : 'Save result'}
          </Button>
        </Group>
      )}
      {open && canEnter && facts.status === 'result-entered' && (
        <Button variant="default" loading={busy} onClick={onSubmit}>
          Submit for verification
        </Button>
      )}
      {open && canVerify && facts.status === 'awaiting-verification' && (
        <Button loading={busy} onClick={onVerify}>
          Verify result
        </Button>
      )}
    </Stack>
  );
}

function ReleaseSection({
  workspace,
  busy,
  open,
  canRelease,
  onRelease,
}: {
  workspace: OrderWorkspace;
  busy: boolean;
  open: boolean;
  canRelease: boolean;
  onRelease: (reason?: string) => void;
}): JSX.Element {
  const [reason, setReason] = useState('');
  const released = workspace.reports.some((report) => (report.presentedForm?.length ?? 0) > 0);
  const ready = workspace.tests.filter((test) => testFacts(test).status !== 'cancelled').every((test) => testFacts(test).status === 'verified');
  const latest = workspace.reports[0];
  return (
    <section>
      <Text fw={600} mb="xs">
        Report
      </Text>
      {open && !ready && <Text size="sm">Verify every result before releasing the report.</Text>}
      {open && canRelease && released && (
        <Textarea label="Amendment reason" value={reason} onChange={(event) => setReason(event.currentTarget.value)} />
      )}
      <Group mt="sm">
        {open && canRelease && (
          <Button disabled={!ready} loading={busy} onClick={() => onRelease(reason)}>
            {released ? 'Amend and release' : 'Release report'}
          </Button>
        )}
        {latest?.id && (
          <Button variant="default" component={Link} to={`/lab/reports/${latest.id}`}>
            Open released report
          </Button>
        )}
      </Group>
    </section>
  );
}

function actorReference(
  profile: ReturnType<typeof useMedplumProfile>
): Reference<Practitioner | PractitionerRole> | undefined {
  if (!profile?.id) {
    return undefined;
  }
  const name = 'name' in profile && Array.isArray(profile.name) ? formatHumanName(profile.name[0]) : undefined;
  return { reference: getReferenceString(profile), display: name };
}
