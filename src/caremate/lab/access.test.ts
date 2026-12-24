import { describe, expect, test } from 'vitest';
import { buildLabAccessPolicy, canPerform, rolesFromPractitionerRole } from './access';

describe('laboratory access', () => {
  test('reads composable staff roles from a practitioner role', () => {
    expect(
      rolesFromPractitionerRole({
        resourceType: 'PractitionerRole',
        code: [
          { coding: [{ system: 'urn:caremate:lab:staff-role', code: 'cashier' }] },
          { coding: [{ system: 'urn:caremate:lab:staff-role', code: 'reception' }] },
        ],
      })
    ).toEqual(['reception', 'cashier']);
  });

  test('keeps a cashier from writing results or reports', () => {
    const policy = buildLabAccessPolicy('practitioner-1', ['cashier']);
    expect(policy.resource?.find((item) => item.resourceType === 'Observation')?.interaction).toEqual([
      'read',
      'vread',
      'search',
      'history',
    ]);
    expect(policy.resource?.find((item) => item.resourceType === 'DiagnosticReport')?.interaction).not.toContain('update');
    expect(policy.resource?.find((item) => item.resourceType === 'Invoice')?.interaction).toContain('update');
    expect(canPerform(['cashier'], 'verifyResult')).toBe(false);
    expect(canPerform(['cashier'], 'recordPayment')).toBe(true);
  });

  test('lets a scientist enter results and stops them releasing a report', () => {
    const policy = buildLabAccessPolicy('practitioner-2', ['scientist']);
    const observation = policy.resource?.find((item) => item.resourceType === 'Observation');
    expect(observation?.interaction).toContain('update');
    expect(observation?.interaction).not.toContain('create');
    expect(observation?.writeConstraint?.[0]?.expression).toContain("status = 'preliminary'");
    expect(policy.resource?.find((item) => item.resourceType === 'Specimen')?.interaction).not.toContain('create');
    expect(policy.resource?.find((item) => item.resourceType === 'DiagnosticReport')?.interaction).not.toContain('create');
    expect(canPerform(['scientist'], 'enterResult')).toBe(true);
    expect(canPerform(['scientist'], 'releaseReport')).toBe(false);
  });

  test('lets a verifier release a report only after the order is completed', () => {
    const policy = buildLabAccessPolicy('practitioner-3', ['verifier']);
    expect(policy.resource?.find((item) => item.resourceType === 'DiagnosticReport')?.interaction).not.toContain('create');
    expect(policy.resource?.find((item) => item.resourceType === 'Observation')?.interaction).toContain('update');
    expect(policy.resource?.find((item) => item.resourceType === 'Observation')?.writeConstraint?.[0]?.expression).toContain(
      "status = 'final'"
    );
  });
});
