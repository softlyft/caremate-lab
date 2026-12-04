import { getReferenceString, normalizeErrorString, type InviteRequest, type MedplumClient } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';

export interface PatientPortalInvite {
  firstName: string;
  lastName: string;
  email: string;
}

export type PortalInviteResult = 'sent' | 'email-not-sent';

const EMAIL_NOT_SENT = 'Could not send email';

export function buildPatientPortalInvite(patient: Patient, input: PatientPortalInvite): InviteRequest | undefined {
  const email = input.email.trim();
  if (!email || !patient.id) {
    return undefined;
  }

  return {
    resourceType: 'Patient',
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email,
    scope: 'project',
    sendEmail: true,
    membership: {
      profile: { reference: getReferenceString(patient) },
    },
  };
}

export async function invitePatientToPortal(
  medplum: Pick<MedplumClient, 'invite'>,
  projectId: string,
  body: InviteRequest
): Promise<PortalInviteResult> {
  try {
    await medplum.invite(projectId, body);
    return 'sent';
  } catch (error) {
    if (normalizeErrorString(error).includes(EMAIL_NOT_SENT)) {
      return 'email-not-sent';
    }
    throw error;
  }
}

export function portalInviteNotice(result: PortalInviteResult): { color: 'green' | 'yellow'; message: string } {
  if (result === 'sent') {
    return {
      color: 'green',
      message: 'Portal login created. A link to set the password was sent.',
    };
  }
  return {
    color: 'yellow',
    message: 'Portal login created, but the password email could not be sent. Set the password in the admin app.',
  };
}
