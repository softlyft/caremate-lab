import type {
  ActivityDefinition,
  ChargeItem,
  CodeableConcept,
  Coding,
  DiagnosticReport,
  Extension,
  Identifier,
  Invoice,
  Money,
  Observation,
  Patient,
  Practitioner,
  PractitionerRole,
  Reference,
  ServiceRequest,
  Specimen,
} from '@medplum/fhirtypes';

export const LAB_CATEGORY_SYSTEM = 'http://terminology.hl7.org/CodeSystem/servicerequest-category';
export const LAB_ROLE_SYSTEM = 'urn:caremate:lab:role';
export const ORDER_STATUS_SYSTEM = 'urn:caremate:lab:order-status';
export const ORDER_SOURCE_SYSTEM = 'urn:caremate:lab:order-source';
export const TEST_STATUS_SYSTEM = 'urn:caremate:lab:test-status';
export const TEST_CODE_SYSTEM = 'urn:caremate:lab:test-code';
export const DEPARTMENT_SYSTEM = 'urn:caremate:lab:department';
export const SPECIMEN_STATUS_SYSTEM = 'urn:caremate:lab:specimen-status';
export const ORDER_NUMBER_SYSTEM = 'urn:caremate:lab:order-number';
export const ACCESSION_SYSTEM = 'urn:caremate:lab:accession';
export const CLIENT_ID_SYSTEM = 'urn:caremate:lab:client-id';
export const FACILITY_SYSTEM = 'urn:caremate:lab:facility';
export const REFERRAL_URL = 'urn:caremate:lab:referral-source';
export const CATALOGUE_URL = 'urn:caremate:lab:catalogue';
export const SPECIMEN_TYPE_URL = 'urn:caremate:lab:specimen-type';
export const CONTAINER_URL = 'urn:caremate:lab:container';
export const METHOD_URL = 'urn:caremate:lab:method';
export const UNIT_URL = 'urn:caremate:lab:unit';
export const REFERENCE_URL = 'urn:caremate:lab:reference';
export const TAT_URL = 'urn:caremate:lab:tat-minutes';
export const PRICE_URL = 'urn:caremate:lab:price';
export const RESULT_KIND_URL = 'urn:caremate:lab:result-kind';
export const PANEL_MEMBER_URL = 'urn:caremate:lab:panel-member';
export const PAYMENT_URL = 'urn:caremate:lab:payment';
export const CURRENCY_URL = 'urn:caremate:lab:currency';
export const VERIFIED_BY_URL = 'urn:caremate:lab:verified-by';
export const REPORT_VERSION_URL = 'urn:caremate:lab:report-version';
export const AMENDMENT_URL = 'urn:caremate:lab:amendment-reason';
export const INTERPRETATION_SYSTEM = 'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation';

export const DEFAULT_CURRENCY = 'NGN';

export const ORDER_SOURCES = [
  { code: 'walk-in', label: 'Walk-in' },
  { code: 'clinician', label: 'Clinician referral' },
  { code: 'hospital', label: 'Hospital referral' },
  { code: 'corporate', label: 'Corporate client' },
] as const;

export const ORDER_STATES = [
  { code: 'draft', label: 'Draft' },
  { code: 'placed', label: 'Placed' },
  { code: 'partially-collected', label: 'Partially collected' },
  { code: 'in-progress', label: 'In progress' },
  { code: 'completed', label: 'Completed' },
  { code: 'cancelled', label: 'Cancelled' },
] as const;

export const TEST_STATES = [
  { code: 'pending', label: 'Pending' },
  { code: 'in-progress', label: 'In progress' },
  { code: 'result-entered', label: 'Result entered' },
  { code: 'awaiting-verification', label: 'Awaiting verification' },
  { code: 'verified', label: 'Verified' },
  { code: 'cancelled', label: 'Cancelled' },
] as const;

export const SPECIMEN_STATES = [
  { code: 'expected', label: 'Expected' },
  { code: 'collected', label: 'Collected' },
  { code: 'received', label: 'Received' },
  { code: 'accepted', label: 'Accepted' },
  { code: 'rejected', label: 'Rejected' },
  { code: 'processing', label: 'Processing' },
  { code: 'stored', label: 'Stored' },
  { code: 'disposed', label: 'Disposed' },
] as const;

export const PAYMENT_METHODS = [
  { code: 'cash', label: 'Cash' },
  { code: 'transfer', label: 'Bank transfer' },
  { code: 'pos', label: 'POS' },
] as const;

export const RESULT_FLAGS = [
  { code: 'normal', label: 'Normal', interpretation: 'N' },
  { code: 'low', label: 'Low', interpretation: 'L' },
  { code: 'high', label: 'High', interpretation: 'H' },
  { code: 'abnormal', label: 'Abnormal', interpretation: 'A' },
  { code: 'critical-low', label: 'Critical low', interpretation: 'LL' },
  { code: 'critical-high', label: 'Critical high', interpretation: 'HH' },
  { code: 'critical', label: 'Critical', interpretation: 'AA' },
] as const;

export type OrderSource = (typeof ORDER_SOURCES)[number]['code'];
export type OrderState = (typeof ORDER_STATES)[number]['code'];
export type TestState = (typeof TEST_STATES)[number]['code'];
export type SpecimenState = (typeof SPECIMEN_STATES)[number]['code'];
export type ResultKind = 'quantitative' | 'qualitative' | 'narrative';
export type ResultFlag = (typeof RESULT_FLAGS)[number]['code'];

export function choiceLabel(choices: readonly { code: string; label: string }[], code: string | undefined): string {
  if (!code) {
    return '';
  }
  return choices.find((choice) => choice.code === code)?.label ?? code;
}

export function departmentCode(name: string): string {
  const code = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return code || 'general';
}

export function createTrackingNumber(prefix: 'O' | 'A', when = new Date(), deviceCode?: string): string {
  const month = String(when.getMonth() + 1).padStart(2, '0');
  const day = String(when.getDate()).padStart(2, '0');
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  const device = deviceCode?.trim() ? `${deviceCode.trim().toUpperCase()}-` : '';
  return `${prefix}-${device}${when.getFullYear()}${month}${day}-${suffix}`;
}

export function createClientId(): string {
  return crypto.randomUUID();
}

export function priceAmount(value: string): number {
  if (!value.trim()) {
    return 0;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    return 0;
  }
  return roundMoney(amount);
}

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function currencyCode(currency: string): NonNullable<Money['currency']> {
  return currency as NonNullable<Money['currency']>;
}

export function formatMoney(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function coding(system: string, code: string, display?: string): Coding {
  return { system, code, display };
}

function concept(system: string, code: string, display?: string): CodeableConcept {
  return { coding: [coding(system, code, display)], text: display };
}

export function categoryValue(categories: CodeableConcept[] | undefined, system: string): string | undefined {
  for (const category of categories ?? []) {
    const found = category.coding?.find((item) => item.system === system);
    if (found?.code) {
      return found.code;
    }
  }
  return undefined;
}

function withCategory(
  categories: CodeableConcept[] | undefined,
  system: string,
  code: string,
  display?: string
): CodeableConcept[] {
  const rest = (categories ?? []).filter((category) => !category.coding?.some((item) => item.system === system));
  return [...rest, concept(system, code, display)];
}

export function identifierValue(identifiers: Identifier[] | undefined, system: string): string | undefined {
  return identifiers?.find((item) => item.system === system)?.value;
}

function withIdentifier(identifiers: Identifier[] | undefined, system: string, value: string): Identifier[] {
  const rest = (identifiers ?? []).filter((item) => item.system !== system);
  return [...rest, { system, value }];
}

function extensionValue(extensions: Extension[] | undefined, url: string): Extension | undefined {
  return extensions?.find((item) => item.url === url);
}

function extensionString(extensions: Extension[] | undefined, url: string): string | undefined {
  const found = extensionValue(extensions, url);
  return found?.valueString ?? found?.valueCode;
}

function stringExtension(url: string, value: string | undefined): Extension | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }
  return { url, valueString: trimmed };
}

function replaceExtensions(extensions: Extension[] | undefined, url: string, next: Extension[]): Extension[] {
  return [...(extensions ?? []).filter((item) => item.url !== url), ...next];
}

export interface CatalogueDraft {
  id?: string;
  version: string;
  code: string;
  name: string;
  kind: 'test' | 'panel';
  department: string;
  specimenType: string;
  container: string;
  method: string;
  unit: string;
  referenceText: string;
  tatMinutes: string;
  price: string;
  resultKind: ResultKind;
  members: string[];
  active: boolean;
}

export const emptyCatalogueDraft: CatalogueDraft = {
  version: '1',
  code: '',
  name: '',
  kind: 'test',
  department: '',
  specimenType: '',
  container: '',
  method: '',
  unit: '',
  referenceText: '',
  tatMinutes: '',
  price: '',
  resultKind: 'quantitative',
  members: [],
  active: true,
};

export function catalogueFromResource(resource: ActivityDefinition): CatalogueDraft {
  const members = (resource.extension ?? []).flatMap((item) =>
    item.url === PANEL_MEMBER_URL && item.valueReference?.reference?.startsWith('ActivityDefinition/')
      ? [item.valueReference.reference.slice('ActivityDefinition/'.length)]
      : []
  );
  const price = resource.extension?.find((item) => item.url === PRICE_URL)?.valueMoney?.value;
  const resultKind = extensionString(resource.extension, RESULT_KIND_URL);
  return {
    id: resource.id,
    version: resource.version ?? '1',
    code: identifierValue(resource.identifier, TEST_CODE_SYSTEM) ?? resource.name ?? '',
    name: resource.title ?? resource.name ?? '',
    kind: members.length > 0 || resultKind === 'panel' ? 'panel' : 'test',
    department: resource.topic?.[0]?.text ?? '',
    specimenType: extensionString(resource.extension, SPECIMEN_TYPE_URL) ?? '',
    container: extensionString(resource.extension, CONTAINER_URL) ?? '',
    method: extensionString(resource.extension, METHOD_URL) ?? '',
    unit: extensionString(resource.extension, UNIT_URL) ?? '',
    referenceText: extensionString(resource.extension, REFERENCE_URL) ?? '',
    tatMinutes: extensionString(resource.extension, TAT_URL) ?? '',
    price: price === undefined ? '' : String(price),
    resultKind: resultKind === 'qualitative' || resultKind === 'narrative' ? resultKind : 'quantitative',
    members,
    active: resource.status !== 'retired',
  };
}

export function nextCatalogueVersion(current: string | undefined, changed: boolean): string {
  const version = Number(current);
  const base = Number.isFinite(version) && version > 0 ? version : 1;
  return String(changed ? base + 1 : base);
}

export function catalogueChanged(previous: CatalogueDraft, next: CatalogueDraft): boolean {
  return (
    previous.price !== next.price ||
    previous.unit !== next.unit ||
    previous.referenceText !== next.referenceText ||
    previous.specimenType !== next.specimenType ||
    previous.members.join(',') !== next.members.join(',')
  );
}

export function catalogueToResource(draft: CatalogueDraft, currency: string, previous?: ActivityDefinition): ActivityDefinition {
  const code = draft.code.trim();
  const name = draft.name.trim();
  const members = draft.kind === 'panel' ? draft.members.filter(Boolean) : [];
  const version = previous
    ? nextCatalogueVersion(previous.version, catalogueChanged(catalogueFromResource(previous), { ...draft, members }))
    : draft.version || '1';
  const extensions = [
    stringExtension(SPECIMEN_TYPE_URL, draft.specimenType),
    stringExtension(CONTAINER_URL, draft.container),
    stringExtension(METHOD_URL, draft.method),
    stringExtension(UNIT_URL, draft.unit),
    stringExtension(REFERENCE_URL, draft.referenceText),
    stringExtension(TAT_URL, draft.tatMinutes.trim()),
    stringExtension(RESULT_KIND_URL, draft.kind === 'panel' ? 'panel' : draft.resultKind),
    priceAmount(draft.price) > 0 || draft.price.trim()
      ? { url: PRICE_URL, valueMoney: { value: priceAmount(draft.price), currency: currencyCode(currency) } }
      : undefined,
    ...members.map(
      (member): Extension => ({
        url: PANEL_MEMBER_URL,
        valueReference: { reference: `ActivityDefinition/${member}` },
      })
    ),
  ].filter((item): item is Extension => Boolean(item));

  return {
    ...previous,
    resourceType: 'ActivityDefinition',
    status: draft.active ? 'active' : 'retired',
    kind: 'ServiceRequest',
    name: code.replace(/[^A-Za-z0-9]/g, '') || 'Test',
    title: name,
    version,
    identifier: withIdentifier(previous?.identifier, TEST_CODE_SYSTEM, code),
    code: { text: name, coding: [coding(TEST_CODE_SYSTEM, code, name)] },
    topic: draft.department.trim() ? [{ text: draft.department.trim() }] : undefined,
    extension: extensions,
  };
}

export function validateCatalogue(draft: CatalogueDraft): string | undefined {
  if (!draft.code.trim() || !draft.name.trim()) {
    return 'Enter a code and a name.';
  }
  if (draft.kind === 'test' && !draft.department.trim()) {
    return 'Enter the department that performs this test.';
  }
  if (draft.kind === 'panel' && draft.members.length === 0) {
    return 'Choose the tests included in this panel.';
  }
  if (draft.price.trim() && !Number.isFinite(Number(draft.price))) {
    return 'Enter a price, or leave it blank.';
  }
  return undefined;
}

export interface ChargeLine {
  key: string;
  name: string;
  amount: number;
  currency: string;
}

export function selectionWork(
  catalogue: CatalogueDraft[],
  selectedIds: string[],
  currency: string
): { lines: ChargeLine[]; tests: CatalogueDraft[] } {
  const byId = new Map(catalogue.flatMap((item) => (item.id ? [[item.id, item] as const] : [])));
  const lines: ChargeLine[] = [];
  const tests: CatalogueDraft[] = [];
  const seenTests = new Set<string>();
  const charged = new Set<string>();

  const addTest = (test: CatalogueDraft): void => {
    if (!test.id || seenTests.has(test.id)) {
      return;
    }
    seenTests.add(test.id);
    tests.push(test);
  };

  for (const id of selectedIds) {
    const item = byId.get(id);
    if (!item?.id) {
      continue;
    }
    if (item.kind === 'panel') {
      const members = item.members.flatMap((memberId) => {
        const member = byId.get(memberId);
        return member && member.kind === 'test' ? [member] : [];
      });
      members.forEach(addTest);
      const panelPrice = priceAmount(item.price);
      if (panelPrice > 0) {
        if (!charged.has(item.id)) {
          charged.add(item.id);
          lines.push({ key: item.id, name: item.name, amount: panelPrice, currency });
        }
        members.forEach((member) => member.id && charged.add(member.id));
      } else {
        for (const member of members) {
          if (!member.id || charged.has(member.id)) {
            continue;
          }
          charged.add(member.id);
          lines.push({ key: member.id, name: member.name, amount: priceAmount(member.price), currency });
        }
      }
      continue;
    }
    addTest(item);
    if (!charged.has(item.id)) {
      charged.add(item.id);
      lines.push({ key: item.id, name: item.name, amount: priceAmount(item.price), currency });
    }
  }

  return { lines, tests };
}

export function chargeTotal(lines: ChargeLine[]): number {
  return roundMoney(lines.reduce((sum, line) => sum + line.amount, 0));
}

export interface OrderFacts {
  number?: string;
  source?: string;
  status?: string;
  referral?: string;
}

export function orderFacts(order: ServiceRequest): OrderFacts {
  return {
    number: identifierValue(order.identifier, ORDER_NUMBER_SYSTEM),
    source: categoryValue(order.category, ORDER_SOURCE_SYSTEM),
    status: categoryValue(order.category, ORDER_STATUS_SYSTEM) ?? order.status,
    referral: extensionString(order.extension, REFERRAL_URL),
  };
}

export function testFacts(request: ServiceRequest): {
  status: TestState;
  department: string;
  specimenType: string;
  container: string;
  unit: string;
  referenceText: string;
  resultKind: ResultKind;
  catalogueId?: string;
} {
  const status = categoryValue(request.category, TEST_STATUS_SYSTEM);
  const resultKind = extensionString(request.extension, RESULT_KIND_URL);
  const catalogue = request.extension?.find((item) => item.url === CATALOGUE_URL)?.valueReference?.reference;
  return {
    status: isTestState(status) ? status : 'pending',
    department: request.category?.find((item) => item.coding?.some((codingItem) => codingItem.system === DEPARTMENT_SYSTEM))
      ?.text ??
      request.category?.find((item) => item.coding?.some((codingItem) => codingItem.system === DEPARTMENT_SYSTEM))?.coding?.[0]
        ?.display ??
      '',
    specimenType: extensionString(request.extension, SPECIMEN_TYPE_URL) ?? '',
    container: extensionString(request.extension, CONTAINER_URL) ?? '',
    unit: extensionString(request.extension, UNIT_URL) ?? '',
    referenceText: extensionString(request.extension, REFERENCE_URL) ?? '',
    resultKind: resultKind === 'qualitative' || resultKind === 'narrative' ? resultKind : 'quantitative',
    catalogueId: catalogue?.startsWith('ActivityDefinition/')
      ? catalogue.slice('ActivityDefinition/'.length)
      : undefined,
  };
}

function isTestState(value: string | undefined): value is TestState {
  return TEST_STATES.some((state) => state.code === value);
}

export function isOrderRequest(request: ServiceRequest): boolean {
  return categoryValue(request.category, LAB_ROLE_SYSTEM) === 'order';
}

export function buildOrderRequest(input: {
  patient: Patient;
  patientName: string;
  source: OrderSource;
  referral: string;
  note: string;
  priority: NonNullable<ServiceRequest['priority']>;
  orderNumber: string;
  authoredOn: string;
}): ServiceRequest {
  const referral = input.referral.trim();
  const note = input.note.trim();
  return {
    resourceType: 'ServiceRequest',
    status: 'active',
    intent: 'order',
    priority: input.priority,
    category: [
      concept(LAB_CATEGORY_SYSTEM, 'laboratory', 'Laboratory'),
      concept(LAB_ROLE_SYSTEM, 'order', 'Order'),
      concept(ORDER_STATUS_SYSTEM, 'placed', 'Placed'),
      concept(ORDER_SOURCE_SYSTEM, input.source, choiceLabel(ORDER_SOURCES, input.source)),
    ],
    code: { text: 'Laboratory order' },
    subject: { reference: `Patient/${input.patient.id}`, display: input.patientName },
    authoredOn: input.authoredOn,
    identifier: [
      { system: ORDER_NUMBER_SYSTEM, value: input.orderNumber },
      { system: CLIENT_ID_SYSTEM, value: createClientId() },
    ],
    note: note ? [{ text: note }] : undefined,
    extension: referral ? [{ url: REFERRAL_URL, valueString: referral }] : undefined,
  };
}

export function buildTestRequest(input: {
  order: Reference<ServiceRequest>;
  patient: Reference<Patient>;
  test: CatalogueDraft;
  orderNumber: string;
  authoredOn: string;
}): ServiceRequest {
  const department = input.test.department.trim();
  return {
    resourceType: 'ServiceRequest',
    status: 'active',
    intent: 'order',
    category: [
      concept(LAB_CATEGORY_SYSTEM, 'laboratory', 'Laboratory'),
      concept(LAB_ROLE_SYSTEM, 'test', 'Test'),
      concept(TEST_STATUS_SYSTEM, 'pending', 'Pending'),
      ...(department
        ? [concept(DEPARTMENT_SYSTEM, departmentCode(department), department)]
        : []),
    ],
    code: {
      text: input.test.name,
      coding: [coding(TEST_CODE_SYSTEM, input.test.code, input.test.name)],
    },
    subject: input.patient,
    authoredOn: input.authoredOn,
    basedOn: [input.order],
    identifier: [{ system: ORDER_NUMBER_SYSTEM, value: input.orderNumber }],
    extension: [
      input.test.id
        ? { url: CATALOGUE_URL, valueReference: { reference: `ActivityDefinition/${input.test.id}` } }
        : undefined,
      stringExtension(SPECIMEN_TYPE_URL, input.test.specimenType),
      stringExtension(CONTAINER_URL, input.test.container),
      stringExtension(METHOD_URL, input.test.method),
      stringExtension(UNIT_URL, input.test.unit),
      stringExtension(REFERENCE_URL, input.test.referenceText),
      stringExtension(RESULT_KIND_URL, input.test.resultKind),
    ].filter((item): item is Extension => Boolean(item)),
  };
}

export function withOrderStatus(order: ServiceRequest, status: OrderState): ServiceRequest {
  const fhirStatus: ServiceRequest['status'] =
    status === 'cancelled' ? 'revoked' : status === 'completed' ? 'completed' : status === 'draft' ? 'draft' : 'active';
  return {
    ...order,
    status: fhirStatus,
    category: withCategory(order.category, ORDER_STATUS_SYSTEM, status, choiceLabel(ORDER_STATES, status)),
  };
}

export function withTestStatus(request: ServiceRequest, status: TestState): ServiceRequest {
  const fhirStatus: ServiceRequest['status'] =
    status === 'cancelled' ? 'revoked' : status === 'verified' ? 'completed' : 'active';
  return {
    ...request,
    status: fhirStatus,
    category: withCategory(request.category, TEST_STATUS_SYSTEM, status, choiceLabel(TEST_STATES, status)),
  };
}

export function deriveOrderStatus(
  tests: { id?: string; status: TestState }[],
  specimens: { status: SpecimenState; testIds: string[] }[]
): OrderState {
  if (tests.length > 0 && tests.every((test) => test.status === 'cancelled')) {
    return 'cancelled';
  }
  const live = tests.filter((test) => test.status !== 'cancelled');
  if (live.length > 0 && live.every((test) => test.status === 'verified')) {
    return 'completed';
  }
  if (live.some((test) => test.status !== 'pending')) {
    return 'in-progress';
  }
  const covered = new Set(
    specimens
      .filter((specimen) => specimen.status !== 'rejected' && specimen.status !== 'expected')
      .flatMap((specimen) => specimen.testIds)
  );
  const collected = live.filter((test) => test.id && covered.has(test.id)).length;
  if (collected === 0) {
    return 'placed';
  }
  if (collected < live.length) {
    return 'partially-collected';
  }
  return 'in-progress';
}

export function buildChargeItem(input: {
  line: ChargeLine;
  patient: Reference<Patient>;
  orderNumber: string;
}): ChargeItem {
  return {
    resourceType: 'ChargeItem',
    status: 'billable',
    code: { text: input.line.name },
    subject: input.patient,
    quantity: { value: 1 },
    priceOverride: { value: input.line.amount, currency: currencyCode(input.line.currency) },
    identifier: [{ system: ORDER_NUMBER_SYSTEM, value: input.orderNumber }],
  };
}

export function buildInvoice(input: {
  lines: ChargeLine[];
  charges: Reference<ChargeItem>[];
  patient: Reference<Patient>;
  orderNumber: string;
  currency: string;
  date: string;
}): Invoice {
  const total = chargeTotal(input.lines);
  return {
    resourceType: 'Invoice',
    status: total === 0 ? 'balanced' : 'issued',
    subject: input.patient,
    date: input.date,
    identifier: [{ system: ORDER_NUMBER_SYSTEM, value: input.orderNumber }],
    lineItem: input.charges.map((charge, index) => ({
      sequence: index + 1,
      chargeItemReference: charge,
    })),
    totalNet: { value: total, currency: currencyCode(input.currency) },
    totalGross: { value: total, currency: currencyCode(input.currency) },
  };
}

export interface PaymentRecord {
  id: string;
  method: string;
  amount: number;
  currency: string;
  reference: string;
  paidAt: string;
  voided: boolean;
  voidReason?: string;
}

export function paymentRecords(invoice: Invoice | undefined): PaymentRecord[] {
  if (!invoice?.extension) {
    return [];
  }
  return invoice.extension.flatMap((item) => {
    if (item.url !== PAYMENT_URL) {
      return [];
    }
    const amount = item.extension?.find((part) => part.url === 'amount')?.valueMoney;
    return [
      {
        id: item.extension?.find((part) => part.url === 'id')?.valueString ?? '',
        method: item.extension?.find((part) => part.url === 'method')?.valueString ?? '',
        amount: amount?.value ?? 0,
        currency: amount?.currency ?? invoice.totalNet?.currency ?? DEFAULT_CURRENCY,
        reference: item.extension?.find((part) => part.url === 'reference')?.valueString ?? '',
        paidAt: item.extension?.find((part) => part.url === 'paidAt')?.valueDateTime ?? '',
        voided: item.extension?.find((part) => part.url === 'voided')?.valueBoolean === true,
        voidReason: item.extension?.find((part) => part.url === 'voidReason')?.valueString,
      },
    ];
  });
}

export function amountPaid(invoice: Invoice | undefined): number {
  return roundMoney(
    paymentRecords(invoice)
      .filter((payment) => !payment.voided)
      .reduce((sum, payment) => sum + payment.amount, 0)
  );
}

export function invoiceBalance(invoice: Invoice | undefined): number {
  return roundMoney((invoice?.totalNet?.value ?? 0) - amountPaid(invoice));
}

export function paymentError(balance: number, amount: number): string | undefined {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 'Enter a payment amount.';
  }
  if (amount - balance > 0.001) {
    return 'The payment is more than the balance.';
  }
  return undefined;
}

export function applyPayment(invoice: Invoice, payment: PaymentRecord): Invoice {
  const extension: Extension = {
    url: PAYMENT_URL,
    extension: [
      { url: 'id', valueString: payment.id },
      { url: 'method', valueString: payment.method },
      { url: 'amount', valueMoney: { value: payment.amount, currency: currencyCode(payment.currency) } },
      ...(payment.reference ? [{ url: 'reference', valueString: payment.reference }] : []),
      { url: 'paidAt', valueDateTime: payment.paidAt },
    ],
  };
  const next: Invoice = { ...invoice, extension: [...(invoice.extension ?? []), extension] };
  return settleInvoice(next);
}

export function voidPayment(invoice: Invoice, paymentId: string, reason: string): Invoice {
  const next: Invoice = {
    ...invoice,
    extension: (invoice.extension ?? []).map((item) => {
      if (item.url !== PAYMENT_URL) {
        return item;
      }
      if (item.extension?.find((part) => part.url === 'id')?.valueString !== paymentId) {
        return item;
      }
      return {
        ...item,
        extension: [
          ...(item.extension ?? []).filter((part) => part.url !== 'voided' && part.url !== 'voidReason'),
          { url: 'voided', valueBoolean: true },
          { url: 'voidReason', valueString: reason },
        ],
      };
    }),
  };
  return settleInvoice(next);
}

function settleInvoice(invoice: Invoice): Invoice {
  const balance = invoiceBalance(invoice);
  return { ...invoice, status: balance <= 0 ? 'balanced' : 'issued' };
}

export function specimenState(specimen: Specimen): SpecimenState {
  const value = identifierValue(specimen.identifier, SPECIMEN_STATUS_SYSTEM);
  return SPECIMEN_STATES.some((state) => state.code === value) ? (value as SpecimenState) : 'expected';
}

export function specimenAccession(specimen: Specimen): string {
  return specimen.accessionIdentifier?.value ?? identifierValue(specimen.identifier, ACCESSION_SYSTEM) ?? '';
}

export function specimenTestIds(specimen: Specimen): string[] {
  return (specimen.request ?? []).flatMap((request) =>
    request.reference?.startsWith('ServiceRequest/') ? [request.reference.slice('ServiceRequest/'.length)] : []
  );
}

export function buildSpecimen(input: {
  patient: Reference<Patient>;
  tests: ServiceRequest[];
  accession: string;
  specimenType: string;
  container: string;
  collectedAt: string;
  collector?: Reference<Practitioner | PractitionerRole>;
}): Specimen {
  return {
    resourceType: 'Specimen',
    status: 'unavailable',
    accessionIdentifier: { system: ACCESSION_SYSTEM, value: input.accession },
    identifier: [
      { system: ACCESSION_SYSTEM, value: input.accession },
      { system: SPECIMEN_STATUS_SYSTEM, value: 'collected' },
      { system: CLIENT_ID_SYSTEM, value: createClientId() },
    ],
    type: input.specimenType ? { text: input.specimenType } : undefined,
    subject: input.patient,
    request: input.tests.flatMap((test) => (test.id ? [{ reference: `ServiceRequest/${test.id}` }] : [])),
    collection: {
      collectedDateTime: input.collectedAt,
      collector: input.collector,
      quantity: undefined,
    },
    container: input.container ? [{ description: input.container }] : undefined,
    note: input.container ? [{ text: input.container }] : undefined,
  };
}

const FHIR_SPECIMEN_STATUS: Record<SpecimenState, NonNullable<Specimen['status']>> = {
  expected: 'unavailable',
  collected: 'unavailable',
  received: 'available',
  accepted: 'available',
  rejected: 'unsatisfactory',
  processing: 'available',
  stored: 'available',
  disposed: 'unavailable',
};

export function withSpecimenState(specimen: Specimen, status: SpecimenState, when: string, reason?: string): Specimen {
  const note = reason?.trim();
  return {
    ...specimen,
    status: FHIR_SPECIMEN_STATUS[status],
    identifier: withIdentifier(specimen.identifier, SPECIMEN_STATUS_SYSTEM, status),
    receivedTime: status === 'received' || status === 'accepted' || status === 'processing' ? specimen.receivedTime ?? when : specimen.receivedTime,
    note: note ? [...(specimen.note ?? []), { text: note, time: when }] : specimen.note,
    condition: status === 'rejected' && note ? [{ text: note }] : specimen.condition,
  };
}

export interface ResultDraft {
  value: string;
  flag: ResultFlag;
  comment: string;
}

export function suggestFlag(value: string, referenceText: string): ResultFlag | undefined {
  const numeric = Number(value);
  const match = referenceText.match(/(-?\d+(?:\.\d+)?)\s*[-–]\s*(-?\d+(?:\.\d+)?)/);
  if (!match || !Number.isFinite(numeric)) {
    return undefined;
  }
  const low = Number(match[1]);
  const high = Number(match[2]);
  if (numeric < low) {
    return 'low';
  }
  if (numeric > high) {
    return 'high';
  }
  return 'normal';
}

export function observationValueText(observation: Observation | undefined): string {
  if (!observation) {
    return '';
  }
  if (observation.valueQuantity?.value !== undefined) {
    return String(observation.valueQuantity.value);
  }
  return observation.valueString ?? observation.valueCodeableConcept?.text ?? '';
}

export function observationFlag(observation: Observation | undefined): ResultFlag {
  const code = observation?.interpretation?.[0]?.coding?.[0]?.code;
  return RESULT_FLAGS.find((flag) => flag.interpretation === code)?.code ?? 'normal';
}

export function buildObservation(input: {
  test: ServiceRequest;
  patient: Reference<Patient>;
  specimen?: Reference<Specimen>;
  draft: ResultDraft;
  when: string;
  author?: Reference<Practitioner | PractitionerRole>;
  previous?: Observation;
  correctionReason?: string;
}): Observation {
  const facts = testFacts(input.test);
  const flag = RESULT_FLAGS.find((item) => item.code === input.draft.flag) ?? RESULT_FLAGS[0];
  const value = input.draft.value.trim();
  const previousText = observationValueText(input.previous);
  const correction = input.correctionReason?.trim();
  const note = [
    ...(input.previous?.note ?? []),
    correction
      ? { text: `Corrected from ${previousText || 'blank'} to ${value}. ${correction}`, time: input.when }
      : undefined,
    !correction && input.draft.comment.trim() ? { text: input.draft.comment.trim(), time: input.when } : undefined,
  ].filter((item): item is NonNullable<Observation['note']>[number] => Boolean(item));

  const observation: Observation = {
    ...input.previous,
    resourceType: 'Observation',
    status: correction ? 'corrected' : 'preliminary',
    category: [concept('http://terminology.hl7.org/CodeSystem/observation-category', 'laboratory', 'Laboratory')],
    code: input.test.code ?? { text: 'Laboratory result' },
    subject: input.patient,
    basedOn: input.test.id ? [{ reference: `ServiceRequest/${input.test.id}` }] : undefined,
    specimen: input.specimen,
    effectiveDateTime: input.previous?.effectiveDateTime ?? input.when,
    interpretation: [concept(INTERPRETATION_SYSTEM, flag.interpretation, flag.label)],
    note: note.length > 0 ? note : undefined,
    referenceRange: facts.referenceText ? [{ text: facts.referenceText }] : undefined,
    performer: input.author ? [input.author] : input.previous?.performer,
  };

  if (facts.resultKind === 'quantitative') {
    observation.valueQuantity = { value: Number(value), unit: facts.unit || undefined };
    delete observation.valueString;
  } else {
    observation.valueString = value;
    delete observation.valueQuantity;
  }
  return observation;
}

export function verifyObservation(
  observation: Observation,
  verifier: Reference<Practitioner | PractitionerRole> | undefined,
  when: string
): Observation {
  return {
    ...observation,
    status: 'final',
    issued: when,
    extension: verifier
      ? replaceExtensions(observation.extension, VERIFIED_BY_URL, [
          { url: VERIFIED_BY_URL, valueReference: verifier },
        ])
      : observation.extension,
  };
}

export function reportVersion(report: DiagnosticReport | undefined): number {
  return report?.extension?.find((item) => item.url === REPORT_VERSION_URL)?.valueInteger ?? report?.presentedForm?.length ?? 0;
}

export function releaseReport(
  report: DiagnosticReport | undefined,
  input: {
    html: string;
    data: string;
    when: string;
    author?: Reference<Practitioner | PractitionerRole>;
    patient: Reference<Patient>;
    order: Reference<ServiceRequest>;
    specimens: Reference<Specimen>[];
    results: Reference<Observation>[];
    reason?: string;
  }
): DiagnosticReport {
  const previous = report?.presentedForm ?? [];
  const reason = input.reason?.trim();
  if (previous.length > 0 && !reason) {
    throw new Error('Enter a reason to amend a released report.');
  }
  const version = previous.length + 1;
  return {
    ...report,
    resourceType: 'DiagnosticReport',
    status: previous.length > 0 ? 'amended' : 'final',
    category: [concept('http://terminology.hl7.org/CodeSystem/v2-0074', 'LAB', 'Laboratory')],
    code: { text: 'Laboratory report' },
    subject: input.patient,
    basedOn: [input.order],
    specimen: input.specimens,
    result: input.results,
    issued: input.when,
    resultsInterpreter: input.author ? [input.author] : report?.resultsInterpreter,
    presentedForm: [
      ...previous,
      {
        contentType: 'text/html',
        data: input.data,
        title: previous.length > 0 ? `Amended report ${version}` : 'Laboratory report',
        creation: input.when,
      },
    ],
    extension: [
      ...replaceExtensions(report?.extension, REPORT_VERSION_URL, [
        { url: REPORT_VERSION_URL, valueInteger: version },
      ]).filter((item) => item.url !== AMENDMENT_URL),
      ...(reason ? [{ url: AMENDMENT_URL, valueString: reason }] : []),
    ],
  };
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function reportHtml(input: {
  facilityName: string;
  facilityLines: string[];
  patientName: string;
  patientLines: string[];
  orderNumber: string;
  accessions: string[];
  issued: string;
  author: string;
  version: number;
  amendmentReason?: string;
  rows: { name: string; value: string; unit: string; reference: string; flag: string; comment: string }[];
}): string {
  const rows = input.rows
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.value)} ${escapeHtml(row.unit)}</td><td>${escapeHtml(row.reference)}</td><td>${escapeHtml(row.flag)}</td><td>${escapeHtml(row.comment)}</td></tr>`
    )
    .join('');
  const amendment = input.amendmentReason
    ? `<p><strong>Amendment:</strong> ${escapeHtml(input.amendmentReason)}</p>`
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Laboratory report ${escapeHtml(input.orderNumber)}</title>
<style>body{font-family:sans-serif;color:#172033}table{border-collapse:collapse;width:100%}td,th{border:1px solid #d5deea;padding:6px;text-align:left}h1{font-size:20px}</style>
</head><body><h1>${escapeHtml(input.facilityName)}</h1><p>${input.facilityLines.map(escapeHtml).join('<br>')}</p>
<p><strong>${escapeHtml(input.patientName)}</strong><br>${input.patientLines.map(escapeHtml).join('<br>')}</p>
<p>Order ${escapeHtml(input.orderNumber)} · Accession ${escapeHtml(input.accessions.join(', ') || '—')} · Version ${input.version}<br>Released ${escapeHtml(input.issued)} by ${escapeHtml(input.author)}</p>
${amendment}<table><thead><tr><th>Test</th><th>Result</th><th>Reference</th><th>Flag</th><th>Comment</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
}

export function encodeReport(html: string): string {
  const bytes = new TextEncoder().encode(html);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export function moneyCurrency(money: Money | undefined, fallback = DEFAULT_CURRENCY): string {
  return money?.currency || fallback;
}
