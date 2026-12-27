import { formatHumanName, normalizeErrorString, type MedplumClient } from '@medplum/core';
import type {
  ActivityDefinition,
  Bundle,
  ChargeItem,
  DiagnosticReport,
  Invoice,
  Observation,
  Organization,
  Patient,
  Practitioner,
  PractitionerRole,
  Reference,
  ServiceRequest,
  Specimen,
} from '@medplum/fhirtypes';
import { draftFromPatient, validateOnboarding, withPatientDetails, type OnboardingDraft } from '../onboarding/patientDraft';
import { findLabWorkflowBot } from './accessApi';
import { desktopDeviceCode, requireDesktopOnline } from './offline/runtime';
import {
  ACCESSION_SYSTEM,
  CLIENT_ID_SYSTEM,
  CURRENCY_URL,
  DEFAULT_CURRENCY,
  FACILITY_SYSTEM,
  LAB_ROLE_SYSTEM,
  ORDER_NUMBER_SYSTEM,
  TEST_CODE_SYSTEM,
  amountPaid,
  applyPayment,
  buildChargeItem,
  buildInvoice,
  buildObservation,
  buildOrderRequest,
  buildSpecimen,
  buildTestRequest,
  catalogueFromResource,
  catalogueToResource,
  chargeTotal,
  createTrackingNumber,
  deriveOrderStatus,
  encodeReport,
  identifierValue,
  invoiceBalance,
  orderFacts,
  paymentError,
  paymentRecords,
  releaseReport,
  reportHtml,
  reportVersion,
  selectionWork,
  specimenState,
  specimenTestIds,
  testFacts,
  SPECIMEN_STATUS_SYSTEM,
  validateCatalogue,
  verifyObservation,
  voidPayment,
  withOrderStatus,
  withSpecimenState,
  withTestStatus,
  type CatalogueDraft,
  type OrderSource,
  type PaymentRecord,
  type ResultDraft,
  type SpecimenState,
} from './model';

export interface FacilityProfile {
  id?: string;
  name: string;
  phone: string;
  street: string;
  city: string;
  currency: string;
}

export interface OrderWorkspace {
  order: ServiceRequest;
  tests: ServiceRequest[];
  specimens: Specimen[];
  invoice?: Invoice;
  observations: Observation[];
  reports: DiagnosticReport[];
  patient?: Patient;
}

export function patientName(patient: Pick<Patient, 'name'> | undefined, fallback = 'Patient'): string {
  return patient?.name?.[0] ? formatHumanName(patient.name[0]) : fallback;
}

export function draftFor(patient: Patient): OnboardingDraft {
  return draftFromPatient(patient);
}

export async function loadFacility(medplum: MedplumClient): Promise<FacilityProfile> {
  const found = await medplum.searchResources('Organization', {
    identifier: `${FACILITY_SYSTEM}|primary`,
    _count: '1',
  });
  return facilityFrom(found[0]);
}

export async function saveFacility(medplum: MedplumClient, draft: FacilityProfile): Promise<FacilityProfile> {
  const currency = draft.currency.trim().toUpperCase() || DEFAULT_CURRENCY;
  const organization: Organization = {
    resourceType: 'Organization',
    id: draft.id,
    name: draft.name.trim() || 'Laboratory',
    identifier: [{ system: FACILITY_SYSTEM, value: 'primary' }],
    telecom: draft.phone.trim() ? [{ system: 'phone', value: draft.phone.trim() }] : undefined,
    address: draft.street.trim() || draft.city.trim() ? [{ line: draft.street.trim() ? [draft.street.trim()] : undefined, city: draft.city.trim() || undefined }] : undefined,
    extension: [{ url: CURRENCY_URL, valueCode: currency }],
  };
  await requireDesktopOnline('Saving the facility');
  const saved = draft.id ? await medplum.updateResource(organization) : await medplum.createResource(organization);
  return facilityFrom(saved);
}

function facilityFrom(organization: Organization | undefined): FacilityProfile {
  return {
    id: organization?.id,
    name: organization?.name ?? '',
    phone: organization?.telecom?.find((item) => item.system === 'phone')?.value ?? '',
    street: organization?.address?.[0]?.line?.[0] ?? '',
    city: organization?.address?.[0]?.city ?? '',
    currency: organization?.extension?.find((item) => item.url === CURRENCY_URL)?.valueCode || DEFAULT_CURRENCY,
  };
}

export async function loadCatalogue(medplum: MedplumClient): Promise<CatalogueDraft[]> {
  const items = await medplum.searchResources('ActivityDefinition', { _count: String(LIST_CAPS.catalogue), _sort: 'title' });
  return items.filter((item) => identifierValue(item.identifier, TEST_CODE_SYSTEM)).map(catalogueFromResource);
}

export async function saveCatalogueItem(
  medplum: MedplumClient,
  draft: CatalogueDraft,
  currency: string
): Promise<CatalogueDraft> {
  const error = validateCatalogue(draft);
  if (error) {
    throw new Error(error);
  }
  await requireDesktopOnline('Editing the catalogue');
  const previous = draft.id ? await medplum.readResource('ActivityDefinition', draft.id) : undefined;
  const resource = catalogueToResource(draft, currency, previous);
  const saved: ActivityDefinition = draft.id
    ? await medplum.updateResource({ ...resource, id: draft.id })
    : await medplum.createResource(resource);
  return catalogueFromResource(saved);
}

export async function searchPatients(medplum: MedplumClient, name: string): Promise<Patient[]> {
  const query = name.trim();
  return medplum.searchResources('Patient', {
    ...(query ? { name: query } : {}),
    _count: '20',
    _sort: '-_lastUpdated',
  });
}

export async function updatePatient(medplum: MedplumClient, patient: Patient, draft: OnboardingDraft): Promise<Patient> {
  const error = validateOnboarding(draft);
  if (error) {
    throw new Error(error);
  }
  return medplum.updateResource(withPatientDetails(patient, draft));
}

export const LIST_CAPS = {
  orders: 100,
  specimens: 100,
  work: 200,
  reports: 100,
  invoices: 100,
  catalogue: 500,
} as const;

export async function listOrders(medplum: MedplumClient): Promise<ServiceRequest[]> {
  return medplum.searchResources('ServiceRequest', {
    category: `${LAB_ROLE_SYSTEM}|order`,
    _count: String(LIST_CAPS.orders),
    _sort: '-authored',
  });
}

export async function listPatientOrders(medplum: MedplumClient, patientId: string): Promise<ServiceRequest[]> {
  return medplum.searchResources('ServiceRequest', {
    subject: `Patient/${patientId}`,
    category: `${LAB_ROLE_SYSTEM}|order`,
    _count: '50',
    _sort: '-authored',
  });
}

export async function placeOrder(
  medplum: MedplumClient,
  input: {
    patient: Patient;
    source: OrderSource;
    referral: string;
    note: string;
    priority: NonNullable<ServiceRequest['priority']>;
    catalogue: CatalogueDraft[];
    selectedIds: string[];
    currency: string;
  }
): Promise<ServiceRequest> {
  if (!input.patient.id) {
    throw new Error('Choose a patient.');
  }
  if (input.source !== 'walk-in' && !input.referral.trim()) {
    throw new Error('Enter the referring clinician, clinic, hospital, or corporate client.');
  }
  const work = selectionWork(input.catalogue, input.selectedIds, input.currency || DEFAULT_CURRENCY);
  if (work.tests.length === 0) {
    throw new Error('Choose at least one test.');
  }
  const authoredOn = new Date().toISOString();
  const patientRef: Reference<Patient> = {
    reference: `Patient/${input.patient.id}`,
    display: patientName(input.patient),
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    const orderNumber = await uniqueNumber(medplum, 'O');
    const orderUrl = `urn:uuid:${crypto.randomUUID()}`;
    const order = buildOrderRequest({
      patient: input.patient,
      patientName: patientName(input.patient),
      source: input.source,
      referral: input.referral,
      note: input.note,
      priority: input.priority,
      orderNumber,
      authoredOn,
    });
    const orderRef: Reference<ServiceRequest> = { reference: orderUrl };
    const tests = work.tests.map((test) =>
      buildTestRequest({ order: orderRef, patient: patientRef, test, orderNumber, authoredOn })
    );
    const chargeUrls = work.lines.map(() => `urn:uuid:${crypto.randomUUID()}`);
    const charges = work.lines.map((line) => buildChargeItem({ line, patient: patientRef, orderNumber }));
    const invoice = buildInvoice({
      lines: work.lines,
      charges: chargeUrls.map((reference) => ({ reference })),
      patient: patientRef,
      orderNumber,
      currency: input.currency || DEFAULT_CURRENCY,
      date: authoredOn,
    });
    const bundle: Bundle = {
      resourceType: 'Bundle',
      type: 'transaction',
      entry: [
        { fullUrl: orderUrl, resource: order, request: { method: 'POST', url: 'ServiceRequest' } },
        ...tests.map((resource) => ({
          fullUrl: `urn:uuid:${crypto.randomUUID()}`,
          resource,
          request: { method: 'POST' as const, url: 'ServiceRequest' },
        })),
        ...charges.map((resource, index) => ({
          fullUrl: chargeUrls[index],
          resource,
          request: { method: 'POST' as const, url: 'ChargeItem' },
        })),
        {
          fullUrl: `urn:uuid:${crypto.randomUUID()}`,
          resource: invoice,
          request: { method: 'POST', url: 'Invoice' },
        },
      ],
    };
    let result: Bundle;
    try {
      result = await medplum.executeBatch(bundle);
    } catch (error) {
      const message = normalizeErrorString(error);
      if (message.toLowerCase().includes('transaction')) {
        throw new Error('A super administrator must enable transaction bundles on this laboratory project.');
      }
      throw error;
    }
    const created = result.entry?.[0]?.resource;
    if (created?.resourceType === 'ServiceRequest' && created.id) {
      const duplicates = await medplum.searchResources('ServiceRequest', {
        identifier: `${ORDER_NUMBER_SYSTEM}|${orderNumber}`,
        _count: '2',
      });
      if (duplicates.length > 1) {
        throw new Error('The order number was already used. Place the order again.');
      }
      return created;
    }
  }
  throw new Error('Could not place the order. Try again.');
}

export async function loadOrder(medplum: MedplumClient, id: string): Promise<OrderWorkspace> {
  const order = await medplum.readResource('ServiceRequest', id);
  const number = orderFacts(order).number;
  const [tests, invoices, reports] = await Promise.all([
    medplum.searchResources('ServiceRequest', { 'based-on': `ServiceRequest/${id}`, _count: '50' }),
    number
      ? medplum.searchResources('Invoice', { identifier: `${ORDER_NUMBER_SYSTEM}|${number}`, _count: '1' })
      : Promise.resolve([]),
    medplum.searchResources('DiagnosticReport', { 'based-on': `ServiceRequest/${id}`, _sort: '-issued', _count: '5' }),
  ]);
  const specimens = await specimensFor(medplum, order.subject?.reference, tests);
  const observations = (
    await Promise.all(
      tests.map((test) =>
        test.id
          ? medplum.searchResources('Observation', { 'based-on': `ServiceRequest/${test.id}`, _count: '20', _sort: '-_lastUpdated' })
          : Promise.resolve([])
      )
    )
  ).flat();
  const patientId = order.subject?.reference?.startsWith('Patient/')
    ? order.subject.reference.slice('Patient/'.length)
    : undefined;
  const patient = patientId ? await medplum.readResource('Patient', patientId) : undefined;
  return { order, tests, specimens, invoice: invoices[0], observations, reports, patient };
}

async function specimensFor(
  medplum: MedplumClient,
  subject: string | undefined,
  tests: ServiceRequest[]
): Promise<Specimen[]> {
  if (!subject) {
    return [];
  }
  const found = await medplum.searchResources('Specimen', { subject, _count: '100', _sort: '-_lastUpdated' });
  const ids = new Set(tests.flatMap((test) => (test.id ? [`ServiceRequest/${test.id}`] : [])));
  return found.filter((specimen) => specimen.request?.some((request) => request.reference && ids.has(request.reference)));
}

export async function recordPayment(
  medplum: MedplumClient,
  invoice: Invoice,
  input: { method: string; amount: number; reference: string }
): Promise<Invoice> {
  const error = paymentError(invoiceBalance(invoice), input.amount);
  if (error) {
    throw new Error(error);
  }
  const payment: PaymentRecord = {
    id: createTrackingNumber('O').slice(2),
    method: input.method.trim(),
    amount: input.amount,
    currency: invoice.totalNet?.currency ?? DEFAULT_CURRENCY,
    reference: input.reference.trim(),
    paidAt: new Date().toISOString(),
    voided: false,
  };
  if (!payment.method) {
    throw new Error('Choose how the payment was received.');
  }
  await assertInvoiceOrderOpen(medplum, invoice);
  return updateInvoice(medplum, invoice, (current) => {
    const error = paymentError(invoiceBalance(current), input.amount);
    if (error) {
      throw new Error(error);
    }
    return applyPayment(current, { ...payment, amount: input.amount });
  });
}

export async function voidInvoicePayment(
  medplum: MedplumClient,
  invoice: Invoice,
  paymentId: string,
  reason: string
): Promise<Invoice> {
  if (!reason.trim()) {
    throw new Error('Enter a reason for voiding the payment.');
  }
  await assertInvoiceOrderOpen(medplum, invoice);
  return updateInvoice(medplum, invoice, (current) => voidPayment(current, paymentId, reason.trim()));
}

export async function collectSpecimens(
  medplum: MedplumClient,
  workspace: OrderWorkspace,
  collector?: Reference<Practitioner | PractitionerRole>
): Promise<void> {
  assertOrderOpen(workspace);
  const covered = new Set(
    workspace.specimens.filter((specimen) => specimenState(specimen) !== 'rejected').flatMap(specimenTestIds)
  );
  const pending = workspace.tests.filter((test) => test.id && !covered.has(test.id) && testFacts(test).status !== 'cancelled');
  if (pending.length === 0) {
    throw new Error('Every test already has a specimen.');
  }
  const groups = new Map<string, ServiceRequest[]>();
  for (const test of pending) {
    const facts = testFacts(test);
    const key = `${facts.specimenType}||${facts.container}`;
    groups.set(key, [...(groups.get(key) ?? []), test]);
  }
  const created: Specimen[] = [];
  const collectedAt = new Date().toISOString();
  const drafts: Specimen[] = [];
  for (const group of groups.values()) {
    const facts = testFacts(group[0]);
    drafts.push(
      buildSpecimen({
        patient: asPatient(workspace.order.subject),
        tests: group,
        accession: await uniqueNumber(medplum, 'A'),
        specimenType: facts.specimenType,
        container: facts.container,
        collectedAt,
        collector,
      })
    );
  }
  const bot = await findLabWorkflowBot(medplum);
  if (bot?.id && workspace.order.id) {
    const result = (await medplum.executeBot(bot.id, {
      action: 'collectSpecimens',
      orderId: workspace.order.id,
      specimens: drafts,
    })) as { specimens?: Specimen[] };
    created.push(...(result.specimens ?? []));
  } else {
    for (const draft of drafts) {
      created.push(await createSpecimenIfFree(medplum, draft));
    }
  }
  invalidateLabSearches(medplum);
  await syncOrder(medplum, workspace.order, workspace.tests, [...workspace.specimens, ...created]);
}

export async function changeSpecimen(
  medplum: MedplumClient,
  workspace: OrderWorkspace,
  specimenId: string,
  status: SpecimenState,
  reason?: string
): Promise<void> {
  assertOrderOpen(workspace);
  if ((status === 'rejected' || status === 'disposed') && !reason?.trim()) {
    throw new Error(status === 'rejected' ? 'Enter the reason for rejection.' : 'Enter a note for disposal.');
  }
  const specimen = workspace.specimens.find((item) => item.id === specimenId);
  if (!specimen) {
    throw new Error('Specimen was not found.');
  }
  const updated = await medplum.updateResource(withSpecimenState(specimen, status, new Date().toISOString(), reason));
  await syncOrder(
    medplum,
    workspace.order,
    workspace.tests,
    workspace.specimens.map((item) => (item.id === specimenId ? updated : item))
  );
}

export async function saveResult(
  medplum: MedplumClient,
  workspace: OrderWorkspace,
  test: ServiceRequest,
  draft: ResultDraft,
  author?: Reference<Practitioner | PractitionerRole>,
  correctionReason?: string
): Promise<void> {
  assertOrderOpen(workspace);
  if (!test.id) {
    throw new Error('This test cannot be updated.');
  }
  const facts = testFacts(test);
  if (facts.status === 'cancelled') {
    throw new Error('This test is cancelled.');
  }
  const value = draft.value.trim();
  if (!value) {
    throw new Error('Enter the result.');
  }
  if (facts.resultKind === 'quantitative' && !Number.isFinite(Number(value))) {
    throw new Error('Enter a numeric result.');
  }
  const specimen = acceptedSpecimen(workspace.specimens, test.id);
  if (!specimen?.id) {
    throw new Error('Accept the specimen before entering a result.');
  }
  const previous = observationFor(workspace.observations, test.id);
  const locked = previous && (previous.status === 'final' || previous.status === 'corrected' || previous.status === 'amended');
  if (locked && !correctionReason?.trim()) {
    throw new Error('Enter a reason for the correction.');
  }
  const observation = buildObservation({
    test,
    patient: asPatient(workspace.order.subject),
    specimen: { reference: `Specimen/${specimen.id}` },
    draft: { ...draft, value },
    when: new Date().toISOString(),
    author,
    previous,
    correctionReason: locked ? correctionReason : undefined,
  });
  const bot = await findLabWorkflowBot(medplum);
  if (bot?.id && workspace.order.id && !previous?.id) {
    await medplum.executeBot(bot.id, {
      action: 'saveResult',
      orderId: workspace.order.id,
      testId: test.id,
      observation,
    });
    invalidateLabSearches(medplum);
    return;
  }
  const saved = previous?.id ? await medplum.updateResource({ ...observation, id: previous.id }) : await medplum.createResource(observation);
  const updatedTest = await medplum.updateResource(withTestStatus(test, 'result-entered'));
  await syncOrder(
    medplum,
    workspace.order,
    workspace.tests.map((item) => (item.id === test.id ? updatedTest : item)),
    workspace.specimens
  );
  void saved;
}

export async function submitResult(medplum: MedplumClient, workspace: OrderWorkspace, test: ServiceRequest): Promise<void> {
  assertOrderOpen(workspace);
  if (testFacts(test).status !== 'result-entered') {
    throw new Error('Enter the result before submitting it.');
  }
  const updated = await medplum.updateResource(withTestStatus(test, 'awaiting-verification'));
  await syncOrder(
    medplum,
    workspace.order,
    workspace.tests.map((item) => (item.id === test.id ? updated : item)),
    workspace.specimens
  );
}

export async function verifyResult(
  medplum: MedplumClient,
  workspace: OrderWorkspace,
  test: ServiceRequest,
  verifier?: Reference<Practitioner | PractitionerRole>
): Promise<void> {
  assertOrderOpen(workspace);
  if (!test.id || testFacts(test).status !== 'awaiting-verification') {
    throw new Error('Submit the result for verification first.');
  }
  const observation = observationFor(workspace.observations, test.id);
  if (!observation?.id) {
    throw new Error('There is no result to verify.');
  }
  await requireDesktopOnline('Verifying a result');
  await medplum.updateResource(verifyObservation(observation, verifier, new Date().toISOString()));
  const updated = await medplum.updateResource(withTestStatus(test, 'verified'));
  await syncOrder(
    medplum,
    workspace.order,
    workspace.tests.map((item) => (item.id === test.id ? updated : item)),
    workspace.specimens
  );
}

export async function releaseOrderReport(
  medplum: MedplumClient,
  workspace: OrderWorkspace,
  author: Reference<Practitioner | PractitionerRole> | undefined,
  authorName: string,
  facility: FacilityProfile,
  reason?: string
): Promise<DiagnosticReport> {
  assertOrderOpen(workspace);
  await requireDesktopOnline('Releasing a report');
  const live = workspace.tests.filter((test) => testFacts(test).status !== 'cancelled');
  if (live.length === 0 || live.some((test) => testFacts(test).status !== 'verified')) {
    throw new Error('Verify every result before releasing the report.');
  }
  const current = [...workspace.reports].sort((left, right) => reportVersion(right) - reportVersion(left))[0];
  const issued = new Date().toISOString();
  const patientLines = [
    workspace.patient?.birthDate ? `Born ${workspace.patient.birthDate}` : '',
    workspace.patient?.gender ?? '',
    workspace.patient?.telecom?.find((item) => item.system === 'phone')?.value ?? '',
  ].filter(Boolean);
  const rows = live.map((test) => {
    const observation = test.id ? observationFor(workspace.observations, test.id) : undefined;
    const facts = testFacts(test);
    return {
      name: test.code?.text ?? 'Test',
      value: observation?.valueQuantity?.value !== undefined ? String(observation.valueQuantity.value) : observation?.valueString ?? '',
      unit: facts.unit,
      reference: facts.referenceText,
      flag: observation?.interpretation?.[0]?.text ?? observation?.interpretation?.[0]?.coding?.[0]?.display ?? '',
      comment: observation?.note?.map((note) => note.text ?? '').join(' ') ?? '',
    };
  });
  const html = reportHtml({
    facilityName: facility.name || 'Laboratory',
    facilityLines: [facility.phone, [facility.street, facility.city].filter(Boolean).join(', ')].filter(Boolean),
    patientName: patientName(workspace.patient, workspace.order.subject?.display),
    patientLines,
    orderNumber: orderFacts(workspace.order).number ?? workspace.order.id ?? '',
    accessions: workspace.specimens.map((specimen) => specimen.accessionIdentifier?.value ?? '').filter(Boolean),
    issued,
    author: authorName || 'Laboratory staff',
    version: reportVersion(current) + 1,
    amendmentReason: current ? reason : undefined,
    rows,
  });
  const report = releaseReport(current, {
    html,
    data: encodeReport(html),
    when: issued,
    author,
    patient: asPatient(workspace.order.subject, patientName(workspace.patient)),
    order: { reference: `ServiceRequest/${workspace.order.id}` },
    specimens: workspace.specimens.flatMap((specimen) => (specimen.id ? [{ reference: `Specimen/${specimen.id}` }] : [])),
    results: workspace.observations.flatMap((observation) =>
      observation.id && observation.status !== 'cancelled' ? [{ reference: `Observation/${observation.id}` }] : []
    ),
    reason: current ? reason : undefined,
  });
  const bot = await findLabWorkflowBot(medplum);
  if (bot?.id && workspace.order.id) {
    const released = (await medplum.executeBot(bot.id, {
      action: 'releaseReport',
      orderId: workspace.order.id,
      reportId: current?.id,
      report,
    })) as DiagnosticReport;
    invalidateLabSearches(medplum);
    return released;
  }
  return current?.id ? medplum.updateResource({ ...report, id: current.id }) : medplum.createResource(report);
}

export async function cancelOrder(medplum: MedplumClient, workspace: OrderWorkspace): Promise<void> {
  if (orderFacts(workspace.order).status === 'completed') {
    throw new Error('A completed order stays on record. Amend the report instead of cancelling it.');
  }
  await medplum.updateResource(withOrderStatus(workspace.order, 'cancelled'));
  for (const test of workspace.tests) {
    if (testFacts(test).status !== 'verified' && testFacts(test).status !== 'cancelled') {
      await medplum.updateResource(withTestStatus(test, 'cancelled'));
    }
  }
}

export async function listSpecimens(medplum: MedplumClient): Promise<Specimen[]> {
  return medplum.searchResources('Specimen', { _count: String(LIST_CAPS.specimens), _sort: '-_lastUpdated' });
}

export async function listWork(medplum: MedplumClient): Promise<ServiceRequest[]> {
  const tests = await medplum.searchResources('ServiceRequest', {
    category: `${LAB_ROLE_SYSTEM}|test`,
    _count: String(LIST_CAPS.work),
    _sort: '-authored',
  });
  return tests.filter((test) => {
    const status = testFacts(test).status;
    return status === 'pending' || status === 'in-progress' || status === 'result-entered';
  });
}

export async function listVerification(medplum: MedplumClient): Promise<ServiceRequest[]> {
  return medplum.searchResources('ServiceRequest', {
    category: `${LAB_ROLE_SYSTEM}|test`,
    _count: String(LIST_CAPS.work),
    _sort: '-authored',
  }).then((tests) => tests.filter((test) => testFacts(test).status === 'awaiting-verification'));
}

export async function listReports(medplum: MedplumClient): Promise<DiagnosticReport[]> {
  const reports = await medplum.searchResources('DiagnosticReport', { _count: String(LIST_CAPS.reports), _sort: '-issued' });
  return reports.filter((report) => report.code?.text === 'Laboratory report');
}

export async function listInvoices(medplum: MedplumClient): Promise<Invoice[]> {
  return medplum.searchResources('Invoice', { _count: String(LIST_CAPS.invoices), _sort: '-date' });
}

export interface LabSnapshot {
  patients: number;
  ordersToday: number;
  samplesPending: number;
  inProgress: number;
  awaitingVerification: number;
  reportsToday: number;
  outstanding: number;
  recent: { id: string; number: string; patient: string; status: string; when: string }[];
}

export async function loadSnapshot(medplum: MedplumClient, now: Date): Promise<LabSnapshot> {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const today = [`ge${start.toISOString()}`, `lt${end.toISOString()}`];
  const [patients, ordersToday, collected, received, work, verification, reports, outstanding, recent] = await Promise.all([
    countOf(medplum, 'Patient', { _summary: 'count' }),
    countOf(medplum, 'ServiceRequest', { category: `${LAB_ROLE_SYSTEM}|order`, authored: today, _summary: 'count' }),
    countOf(medplum, 'Specimen', { identifier: `${SPECIMEN_STATUS_SYSTEM}|collected`, _summary: 'count' }),
    countOf(medplum, 'Specimen', { identifier: `${SPECIMEN_STATUS_SYSTEM}|received`, _summary: 'count' }),
    countOf(medplum, 'ServiceRequest', { category: 'urn:caremate:lab:test-status|in-progress', _summary: 'count' }),
    countOf(medplum, 'ServiceRequest', { category: 'urn:caremate:lab:test-status|awaiting-verification', _summary: 'count' }),
    countOf(medplum, 'DiagnosticReport', {
      status: 'final,amended',
      category: 'http://terminology.hl7.org/CodeSystem/v2-0074|LAB',
      issued: today,
      _summary: 'count',
    }),
    countOf(medplum, 'Invoice', { status: 'issued', _summary: 'count' }),
    medplum.searchResources('ServiceRequest', { category: `${LAB_ROLE_SYSTEM}|order`, _count: '8', _sort: '-authored' }),
  ]);
  const entered = await countOf(medplum, 'ServiceRequest', {
    category: 'urn:caremate:lab:test-status|result-entered',
    _summary: 'count',
  });
  return {
    patients,
    ordersToday,
    samplesPending: collected + received,
    inProgress: work + entered,
    awaitingVerification: verification,
    reportsToday: reports,
    outstanding,
    recent: recent.flatMap((order) =>
      order.id
        ? [
            {
              id: order.id,
              number: orderFacts(order).number ?? order.id,
              patient: order.subject?.display ?? 'Patient',
              status: orderFacts(order).status ?? order.status ?? '',
              when: order.authoredOn ?? '',
            },
          ]
        : []
    ),
  };
}

export function orderBalance(invoice: Invoice | undefined): { total: number; paid: number; balance: number; currency: string } {
  return {
    total: invoice?.totalNet?.value ?? 0,
    paid: amountPaid(invoice),
    balance: invoiceBalance(invoice),
    currency: invoice?.totalNet?.currency ?? DEFAULT_CURRENCY,
  };
}

export function pricedSelection(catalogue: CatalogueDraft[], selectedIds: string[], currency: string): { total: number; currency: string } {
  const work = selectionWork(catalogue, selectedIds, currency);
  return { total: chargeTotal(work.lines), currency };
}

export { observationFor, paymentRecords };

export function acceptedSpecimen(specimens: Specimen[], testId: string): Specimen | undefined {
  return specimens.find((specimen) => {
    const status = specimenState(specimen);
    return (status === 'accepted' || status === 'processing') && specimenTestIds(specimen).includes(testId);
  });
}

function observationFor(observations: Observation[], testId: string): Observation | undefined {
  const matches = observations.filter(
    (observation) =>
      observation.status !== 'cancelled' &&
      observation.basedOn?.some((item) => item.reference === `ServiceRequest/${testId}`)
  );
  return (
    matches.find((observation) => observation.status === 'final' || observation.status === 'corrected' || observation.status === 'amended') ??
    matches[0]
  );
}

async function syncOrder(
  medplum: MedplumClient,
  order: ServiceRequest,
  tests: ServiceRequest[],
  specimens: Specimen[]
): Promise<void> {
  if (orderFacts(order).status === 'cancelled') {
    return;
  }
  const status = deriveOrderStatus(
    tests.map((test) => ({ id: test.id, status: testFacts(test).status })),
    specimens.map((specimen) => ({ status: specimenState(specimen), testIds: specimenTestIds(specimen) }))
  );
  if (orderFacts(order).status === status) {
    return;
  }
  await medplum.updateResource(withOrderStatus(order, status));
}

function invalidateLabSearches(medplum: MedplumClient): void {
  medplum.invalidateSearches('Observation');
  medplum.invalidateSearches('Specimen');
  medplum.invalidateSearches('ServiceRequest');
  medplum.invalidateSearches('DiagnosticReport');
  medplum.invalidateSearches('Invoice');
}

function assertOrderOpen(workspace: OrderWorkspace): void {
  if (orderFacts(workspace.order).status === 'cancelled') {
    throw new Error('This order is cancelled.');
  }
}

async function assertInvoiceOrderOpen(medplum: MedplumClient, invoice: Invoice): Promise<void> {
  const number = identifierValue(invoice.identifier, ORDER_NUMBER_SYSTEM);
  if (!number) {
    return;
  }
  const orders = await medplum.searchResources('ServiceRequest', {
    identifier: `${ORDER_NUMBER_SYSTEM}|${number}`,
    category: `${LAB_ROLE_SYSTEM}|order`,
    _count: '1',
  });
  if (orders[0] && orderFacts(orders[0]).status === 'cancelled') {
    throw new Error('This order is cancelled.');
  }
}

async function updateInvoice(
  medplum: MedplumClient,
  invoice: Invoice,
  mutate: (current: Invoice) => Invoice
): Promise<Invoice> {
  if (!invoice.id) {
    throw new Error('The invoice cannot be updated.');
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await medplum.readResource('Invoice', invoice.id);
    const next = mutate(current);
    try {
      return await medplum.updateResource(next, {
        headers: current.meta?.versionId ? { 'If-Match': `W/"${current.meta.versionId}"` } : undefined,
      });
    } catch (error) {
      if (attempt === 2 || !isConflict(error)) {
        throw error;
      }
    }
  }
  throw new Error('The invoice changed. Reload and try again.');
}

function isConflict(error: unknown): boolean {
  const text = normalizeErrorString(error).toLowerCase();
  return text.includes('precondition') || text.includes('if-match') || text.includes('conflict') || text.includes('version');
}

async function createSpecimenIfFree(medplum: MedplumClient, specimen: Specimen): Promise<Specimen> {
  const accession = specimen.accessionIdentifier?.value;
  const clientId = identifierValue(specimen.identifier, CLIENT_ID_SYSTEM);
  if (!accession || !clientId) {
    throw new Error('The specimen is missing an accession.');
  }
  const saved = await medplum.createResourceIfNoneExist(specimen, `identifier=${ACCESSION_SYSTEM}|${accession}`);
  if (identifierValue(saved.identifier, CLIENT_ID_SYSTEM) === clientId) {
    return saved;
  }
  throw new Error('Could not assign a unique accession. Try again.');
}

async function uniqueNumber(medplum: MedplumClient, prefix: 'O' | 'A'): Promise<string> {
  const resourceType = prefix === 'O' ? 'ServiceRequest' : 'Specimen';
  const system = prefix === 'O' ? ORDER_NUMBER_SYSTEM : ACCESSION_SYSTEM;
  for (let attempt = 0; attempt < 5; attempt++) {
    const value = createTrackingNumber(prefix, new Date(), await desktopDeviceCode());
    const existing = await medplum.searchResources(resourceType, { identifier: `${system}|${value}`, _count: '1' });
    if (existing.length === 0) {
      return value;
    }
  }
  throw new Error('Could not assign a unique number. Try again.');
}

async function countOf(
  medplum: MedplumClient,
  resourceType: 'Patient' | 'ServiceRequest' | 'Specimen' | 'DiagnosticReport' | 'Invoice',
  query: Record<string, string | string[]>
): Promise<number> {
  const bundle = await medplum.search(resourceType, toQuery(query));
  return bundle.total ?? 0;
}

function asPatient(reference: Reference | undefined, display = 'Patient'): Reference<Patient> {
  return { reference: reference?.reference, display: reference?.display ?? display };
}

function toQuery(query: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, item);
      }
    } else if (value !== undefined) {
      params.set(key, value);
    }
  }
  return params;
}
