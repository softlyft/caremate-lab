import { OperationOutcomeError } from '@medplum/core';
import type { Patient, ProjectMembership } from '@medplum/fhirtypes';
import { describe, expect, test, vi } from 'vitest';
import { buildPatientPortalInvite, invitePatientToPortal, portalInviteNotice } from './invitePatient';

const patient: Patient = { resourceType: 'Patient', id: 'patient-1' };

describe('patient portal invite', () => {
  test('skips the invite when the chart has no email', () => {
    expect(buildPatientPortalInvite(patient, { firstName: 'Ada', lastName: 'Okeke', email: '  ' })).toBeUndefined();
  });

  test('invites the existing chart as a project-scoped patient and sends the password email', () => {
    expect(buildPatientPortalInvite(patient, { firstName: ' Ada ', lastName: ' Okeke ', email: 'Ada@Example.com ' })).toEqual({
      resourceType: 'Patient',
      firstName: 'Ada',
      lastName: 'Okeke',
      email: 'Ada@Example.com',
      scope: 'project',
      sendEmail: true,
      membership: { profile: { reference: 'Patient/patient-1' } },
    });
  });

  test('keeps the portal account when the password email cannot be sent', async () => {
    const invite = vi.fn().mockRejectedValue(
      new OperationOutcomeError({
        resourceType: 'OperationOutcome',
        issue: [
          {
            severity: 'error',
            code: 'exception',
            details: { text: 'Could not send email. Make sure you have AWS SES set up.' },
          },
        ],
      })
    );

    await expect(invitePatientToPortal({ invite }, 'hospital-1', { resourceType: 'Patient', firstName: 'Ada', lastName: 'Okeke' })).resolves.toBe(
      'email-not-sent'
    );
    expect(portalInviteNotice('email-not-sent').message).toMatch(/could not be sent/i);
  });

  test('reports a sent password link', async () => {
    const membership = { resourceType: 'ProjectMembership' } as ProjectMembership;
    const invite = vi.fn().mockResolvedValue(membership);

    await expect(invitePatientToPortal({ invite }, 'hospital-1', { resourceType: 'Patient', firstName: 'Ada', lastName: 'Okeke' })).resolves.toBe(
      'sent'
    );
    expect(portalInviteNotice('sent').message).toMatch(/link to set the password/i);
  });
});
