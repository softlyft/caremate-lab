import type { AccessPolicy, AccessPolicyResource, PractitionerRole } from '@medplum/fhirtypes';

export const STAFF_ROLE_SYSTEM = 'urn:caremate:lab:staff-role';
export const LAB_POLICY_PREFIX = 'CareMate laboratory';

export const LAB_ROLES = [
  { code: 'administrator', label: 'Laboratory administrator' },
  { code: 'reception', label: 'Reception' },
  { code: 'collector', label: 'Collector' },
  { code: 'scientist', label: 'Scientist' },
  { code: 'verifier', label: 'Verifier' },
  { code: 'cashier', label: 'Cashier' },
  { code: 'auditor', label: 'Auditor' },
] as const;

export type LabRole = (typeof LAB_ROLES)[number]['code'];

export type LabAction =
  | 'registerPatient'
  | 'updatePatient'
  | 'placeOrder'
  | 'cancelOrder'
  | 'recordPayment'
  | 'voidPayment'
  | 'collectSpecimen'
  | 'receiveSpecimen'
  | 'processSpecimen'
  | 'enterResult'
  | 'verifyResult'
  | 'releaseReport'
  | 'viewPayments'
  | 'editCatalogue'
  | 'editFacility'
  | 'assignRoles';

const ROLE_ACTIONS: Record<LabRole, readonly LabAction[]> = {
  administrator: [
    'registerPatient',
    'updatePatient',
    'placeOrder',
    'cancelOrder',
    'recordPayment',
    'voidPayment',
    'collectSpecimen',
    'receiveSpecimen',
    'processSpecimen',
    'enterResult',
    'verifyResult',
    'releaseReport',
    'viewPayments',
    'editCatalogue',
    'editFacility',
    'assignRoles',
  ],
  reception: ['registerPatient', 'updatePatient', 'placeOrder', 'cancelOrder', 'recordPayment', 'viewPayments'],
  collector: ['collectSpecimen', 'receiveSpecimen'],
  scientist: ['receiveSpecimen', 'processSpecimen', 'enterResult'],
  verifier: ['verifyResult', 'releaseReport'],
  cashier: ['recordPayment', 'voidPayment', 'viewPayments'],
  auditor: ['viewPayments'],
};

const READ = ['read', 'vread', 'search', 'history'] as const;
const WRITE = [...READ, 'create', 'update'] as const;
const CREATE = [...READ, 'create'] as const;
const UPDATE = [...READ, 'update'] as const;

const SHARED_READ = [
  'Patient',
  'ServiceRequest',
  'Specimen',
  'Observation',
  'DiagnosticReport',
  'Invoice',
  'ChargeItem',
  'ActivityDefinition',
  'Organization',
  'Practitioner',
  'PractitionerRole',
  'Bot',
] as const;

export function isLabRole(value: string | undefined): value is LabRole {
  return LAB_ROLES.some((role) => role.code === value);
}

export function rolesFromPractitionerRole(role: PractitionerRole | undefined): LabRole[] {
  const codes = (role?.code ?? []).flatMap((concept) =>
    (concept.coding ?? []).flatMap((coding) =>
      coding.system === STAFF_ROLE_SYSTEM && isLabRole(coding.code) ? [coding.code] : []
    )
  );
  return LAB_ROLES.map((role) => role.code).filter((code) => codes.includes(code));
}

export function canPerform(roles: readonly LabRole[], action: LabAction, unrestricted = false): boolean {
  if (unrestricted) {
    return true;
  }
  return roles.some((role) => ROLE_ACTIONS[role].includes(action));
}

export function labPolicyName(practitionerId: string): string {
  return `${LAB_POLICY_PREFIX} ${practitionerId}`;
}

export function buildLabAccessPolicy(practitionerId: string, roles: readonly LabRole[]): AccessPolicy {
  const assigned = new Set(roles);
  const admin = assigned.has('administrator');
  const resources: AccessPolicyResource[] = SHARED_READ.map((resourceType) => ({
    resourceType,
    interaction: [...READ],
  }));

  const grant = (resourceType: string, interaction: AccessPolicyResource['interaction'], expression?: string): void => {
    const existing = resources.find((item) => item.resourceType === resourceType);
    const next: AccessPolicyResource = {
      resourceType,
      interaction,
      ...(expression
        ? { writeConstraint: [{ language: 'text/fhirpath', expression }] }
        : {}),
    };
    if (existing) {
      Object.assign(existing, next);
    } else {
      resources.push(next);
    }
  };

  if (admin || assigned.has('reception')) {
    grant('Patient', [...WRITE]);
  }
  if (admin) {
    grant('ActivityDefinition', [...WRITE]);
    grant('Organization', [...WRITE]);
    grant('PractitionerRole', [...WRITE]);
    grant('AccessPolicy', [...WRITE]);
    grant('ProjectMembership', [...READ, 'update']);
    grant('Bot', [...WRITE]);
    grant('Binary', ['read', 'create']);
  }
  if (admin || assigned.has('reception')) {
    grant('ChargeItem', [...CREATE]);
  }
  if (admin || assigned.has('reception') || assigned.has('cashier')) {
    grant('Invoice', [...WRITE], invoiceConstraint());
  }

  const serviceRequest = serviceRequestConstraint(assigned);
  if (serviceRequest) {
    grant('ServiceRequest', [...WRITE], serviceRequest);
  }
  const specimen = specimenConstraint(assigned);
  if (specimen) {
    grant('Specimen', [...UPDATE], specimen);
  }
  const observation = observationConstraint(assigned);
  if (observation) {
    grant('Observation', [...UPDATE], observation);
  }

  return {
    resourceType: 'AccessPolicy',
    name: labPolicyName(practitionerId),
    resource: resources,
  };
}

function serviceRequestConstraint(roles: Set<LabRole>): string | undefined {
  const clauses: string[] = [];
  if (roles.has('administrator') || roles.has('reception')) {
    clauses.push(
      `(%before.exists().not() and ((${isOrder()} and ${orderStatus('placed')}) or (${isTest()} and ${testStatus('pending')})))`,
      `(%before.exists() and ${beforeNotCancelled()} and ((${isOrder()} and ${beforeIsOrder()} and ${orderStatus('cancelled')} and ${beforeOrderStatusMissing('completed')}) or (${isTest()} and ${testStatus('cancelled')} and ${beforeTestStatusMissing('verified')} and ${beforeTestStatusMissing('cancelled')})))`
    );
  }
  if (roles.has('administrator') || roles.has('collector')) {
    clauses.push(
      `(%before.exists() and ${isOrder()} and ${beforeIsOrder()} and ${beforeNotCancelled()} and ${orderStatusAny(['placed', 'partially-collected', 'in-progress'])})`
    );
  }
  if (roles.has('administrator') || roles.has('scientist')) {
    clauses.push(
      `(%before.exists() and ${isTest()} and ${beforeTestNotCancelled()} and ${testStatusAny(['result-entered', 'awaiting-verification'])})`,
      `(%before.exists() and ${isOrder()} and ${beforeIsOrder()} and ${beforeNotCancelled()} and ${orderStatus('in-progress')})`
    );
  }
  if (roles.has('administrator') || roles.has('verifier')) {
    clauses.push(
      `(%before.exists() and ${isTest()} and ${testStatus('verified')} and ${beforeTestStatus('awaiting-verification')})`,
      `(%before.exists() and ${isOrder()} and ${beforeIsOrder()} and ${beforeNotCancelled()} and ${orderStatusAny(['in-progress', 'completed'])})`
    );
  }
  return clauses.length > 0 ? clauses.join(' or ') : undefined;
}

function specimenConstraint(roles: Set<LabRole>): string | undefined {
  const clauses: string[] = [];
  if (roles.has('administrator') || roles.has('collector')) {
    clauses.push(
      `(%before.exists() and ((${beforeSpecimenStatus('collected')} and ${specimenStatus('received')}) or (${beforeSpecimenStatus('received')} and (${specimenStatus('accepted')} or ${specimenStatus('rejected')}))))`
    );
  }
  if (roles.has('administrator') || roles.has('scientist')) {
    clauses.push(
      `(%before.exists() and ((${beforeSpecimenStatus('accepted')} and ${specimenStatus('processing')}) or (${beforeSpecimenStatus('processing')} and ${specimenStatus('stored')}) or (${beforeSpecimenStatus('stored')} and ${specimenStatus('disposed')})))`
    );
  }
  if (roles.has('administrator') || roles.has('scientist')) {
    clauses.push(
      `(%before.exists() and ((${beforeSpecimenStatus('collected')} and ${specimenStatus('received')}) or (${beforeSpecimenStatus('received')} and (${specimenStatus('accepted')} or ${specimenStatus('rejected')}))))`
    );
  }
  return clauses.length > 0 ? clauses.join(' or ') : undefined;
}

function observationConstraint(roles: Set<LabRole>): string | undefined {
  const clauses: string[] = [];
  if (roles.has('administrator') || roles.has('scientist')) {
    clauses.push(
      `(%before.exists() and %before.status = 'preliminary' and status = 'preliminary')`,
      `(%before.exists() and (%before.status = 'final' or %before.status = 'corrected' or %before.status = 'amended') and status = 'corrected' and note.exists())`
    );
  }
  if (roles.has('administrator') || roles.has('verifier')) {
    clauses.push(
      `(%before.exists() and status = 'final' and (%before.status = 'preliminary' or %before.status = 'corrected' or %before.status = 'amended'))`
    );
  }
  return clauses.length > 0 ? clauses.join(' or ') : undefined;
}

function invoiceConstraint(): string {
  return `%before.exists() implies subject.reference = %before.subject.reference`;
}

function isOrder(): string {
  return `category.coding.where(system = 'urn:caremate:lab:role' and code = 'order').exists()`;
}

function isTest(): string {
  return `category.coding.where(system = 'urn:caremate:lab:role' and code = 'test').exists()`;
}

function beforeIsOrder(): string {
  return `%before.category.coding.where(system = 'urn:caremate:lab:role' and code = 'order').exists()`;
}

function orderStatus(code: string): string {
  return `category.coding.where(system = 'urn:caremate:lab:order-status' and code = '${code}').exists()`;
}

function beforeOrderStatus(code: string): string {
  return `%before.category.coding.where(system = 'urn:caremate:lab:order-status' and code = '${code}').exists()`;
}

function beforeOrderStatusMissing(code: string): string {
  return `%before.category.coding.where(system = 'urn:caremate:lab:order-status' and code = '${code}').exists().not()`;
}

function orderStatusAny(codes: string[]): string {
  return `category.coding.where(system = 'urn:caremate:lab:order-status' and (${codes.map((code) => `code = '${code}'`).join(' or ')})).exists()`;
}

function testStatus(code: string): string {
  return `category.coding.where(system = 'urn:caremate:lab:test-status' and code = '${code}').exists()`;
}

function beforeTestStatus(code: string): string {
  return `%before.category.coding.where(system = 'urn:caremate:lab:test-status' and code = '${code}').exists()`;
}

function beforeTestStatusMissing(code: string): string {
  return `%before.category.coding.where(system = 'urn:caremate:lab:test-status' and code = '${code}').exists().not()`;
}

function testStatusAny(codes: string[]): string {
  return `category.coding.where(system = 'urn:caremate:lab:test-status' and (${codes.map((code) => `code = '${code}'`).join(' or ')})).exists()`;
}

function beforeNotCancelled(): string {
  return `${beforeOrderStatus('cancelled').replace('exists()', 'exists().not()')}`;
}

function beforeTestNotCancelled(): string {
  return `${beforeTestStatus('cancelled').replace('exists()', 'exists().not()')}`;
}

function specimenStatus(code: string): string {
  return `identifier.where(system = 'urn:caremate:lab:specimen-status' and value = '${code}').exists()`;
}

function beforeSpecimenStatus(code: string): string {
  return `%before.identifier.where(system = 'urn:caremate:lab:specimen-status' and value = '${code}').exists()`;
}

