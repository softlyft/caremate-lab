import { formatHumanName, type MedplumClient } from '@medplum/core';
import type { Practitioner, PractitionerRole, ProjectMembership } from '@medplum/fhirtypes';
import type { Bot } from '@medplum/fhirtypes';
import {
  buildLabAccessPolicy,
  canPerform,
  labPolicyName,
  rolesFromPractitionerRole,
  STAFF_ROLE_SYSTEM,
  LAB_ROLES,
  type LabAction,
  type LabRole,
} from './access';
import { requireDesktopOnline } from './offline/runtime';
import { LAB_BOT_SOURCE, LAB_BOT_SYSTEM, LAB_BOT_VALUE } from './workflowBot';

export interface LabAccess {
  roles: LabRole[];
  unrestricted: boolean;
  enforced: boolean;
  can: (action: LabAction) => boolean;
}

export interface StaffMember {
  practitionerId: string;
  name: string;
  membershipId?: string;
  admin: boolean;
  roles: LabRole[];
  policyName: string;
}

export async function findLabWorkflowBot(medplum: MedplumClient): Promise<Bot | undefined> {
  const found = await medplum.searchResources('Bot', {
    identifier: `${LAB_BOT_SYSTEM}|${LAB_BOT_VALUE}`,
    _sort: '-_lastUpdated',
    _count: '5',
  });
  return found[0];
}

export async function installLabWorkflowBot(medplum: MedplumClient): Promise<Bot> {
  await requireDesktopOnline('Installing the workflow bot');
  const project = medplum.getProject();
  if (!project?.features?.includes('bots')) {
    throw new Error('A super administrator must enable bots on this laboratory project before workflow controls can be installed.');
  }
  const existing = await findLabWorkflowBot(medplum);
  const bot =
    existing ??
    (await medplum.createResource<Bot>({
      resourceType: 'Bot',
      name: 'CareMate laboratory workflow',
      identifier: [{ system: LAB_BOT_SYSTEM, value: LAB_BOT_VALUE }],
      runtimeVersion: 'vmcontext',
    }));
  if (!bot.id) {
    throw new Error('The laboratory workflow bot could not be created.');
  }
  await medplum.post(medplum.fhirUrl('Bot', bot.id, '$deploy').toString(), { code: LAB_BOT_SOURCE });
  await ensureBotMembership(medplum, bot.id);
  return bot;
}

async function ensureBotMembership(medplum: MedplumClient, botId: string): Promise<void> {
  const project = medplum.getProject();
  if (!project?.id) {
    throw new Error('The laboratory project could not be loaded.');
  }
  const existing = await medplum.searchResources('ProjectMembership', {
    profile: `Bot/${botId}`,
    _count: '1',
  });
  const policy = await medplum.searchOne('AccessPolicy', { name: 'Default Bot Access Policy' });
  if (!policy?.id) {
    throw new Error('The default bot access policy was not found.');
  }
  if (existing[0]?.id) {
    if (existing[0].accessPolicy?.reference !== `AccessPolicy/${policy.id}`) {
      await medplum.updateResource({
        ...existing[0],
        accessPolicy: { reference: `AccessPolicy/${policy.id}`, display: policy.name },
      });
    }
    return;
  }
  await medplum.createResource({
    resourceType: 'ProjectMembership',
    project: { reference: `Project/${project.id}` },
    user: { reference: `Bot/${botId}` },
    profile: { reference: `Bot/${botId}` },
    accessPolicy: { reference: `AccessPolicy/${policy.id}`, display: policy.name },
  });
}

export async function loadLabAccess(medplum: MedplumClient): Promise<LabAccess> {
  const membership = medplum.getProjectMembership();
  const profile = medplum.getProfile();
  const practitionerId = profile?.resourceType === 'Practitioner' ? profile.id : undefined;
  const roles = practitionerId ? await loadPractitionerRoles(medplum, practitionerId) : [];
  const policyName = membership?.accessPolicy?.display ?? '';
  const enforced = policyName.startsWith('CareMate laboratory') || (roles.length > 0 && !policyName.includes('Default'));
  const unrestricted =
    roles.length === 0 && (membership?.admin === true || policyName.includes('Default') || policyName.length === 0);
  return {
    roles,
    unrestricted,
    enforced,
    can: (action) => canPerform(roles, action, unrestricted),
  };
}

export async function listStaff(medplum: MedplumClient): Promise<StaffMember[]> {
  const [practitioners, memberships, roles] = await Promise.all([
    medplum.searchResources('Practitioner', { _count: '100', _sort: 'name' }),
    medplum.searchResources('ProjectMembership', { _count: '100' }),
    medplum.searchResources('PractitionerRole', { _count: '100' }),
  ]);
  return practitioners.flatMap((practitioner) => {
    if (!practitioner.id) {
      return [];
    }
    const membership = memberships.find((item) => item.profile?.reference === `Practitioner/${practitioner.id}`);
    const role = roles.find((item) => item.practitioner?.reference === `Practitioner/${practitioner.id}`);
    return [
      {
        practitionerId: practitioner.id,
        name: practitionerName(practitioner),
        membershipId: membership?.id,
        admin: membership?.admin === true,
        roles: rolesFromPractitionerRole(role),
        policyName: membership?.accessPolicy?.display ?? '',
      },
    ];
  });
}

export async function saveStaffRoles(
  medplum: MedplumClient,
  practitionerId: string,
  roles: LabRole[],
  currentPractitionerId: string | undefined
): Promise<void> {
  const unique = LAB_ROLES.map((role) => role.code).filter((code) => roles.includes(code));
  if (unique.length === 0) {
    throw new Error('Choose at least one laboratory role.');
  }
  await requireDesktopOnline('Assigning laboratory roles');
  await installLabWorkflowBot(medplum);
  if (currentPractitionerId === practitionerId && !unique.includes('administrator')) {
    throw new Error('Keep the laboratory administrator role on your own account.');
  }
  if (!unique.includes('administrator')) {
    const administrators = await medplum.searchResources('PractitionerRole', {
      role: `${STAFF_ROLE_SYSTEM}|administrator`,
      _count: '20',
    });
    const others = administrators.filter((item) => item.practitioner?.reference !== `Practitioner/${practitionerId}`);
    const current = await loadPractitionerRoles(medplum, practitionerId);
    if (current.includes('administrator') && others.length === 0) {
      throw new Error('Keep at least one laboratory administrator.');
    }
  }

  const membership = await findMembership(medplum, practitionerId);
  if (!membership?.id) {
    throw new Error('This practitioner is not a member of the laboratory project.');
  }

  await upsertPractitionerRole(medplum, practitionerId, unique);
  const policy = await upsertPolicy(medplum, practitionerId, unique);
  const next: ProjectMembership = {
    ...membership,
    admin: unique.includes('administrator'),
    accessPolicy: { reference: `AccessPolicy/${policy.id}`, display: policy.name },
  };
  await medplum.updateResource(next);
}

async function loadPractitionerRoles(medplum: MedplumClient, practitionerId: string): Promise<LabRole[]> {
  const found = await medplum.searchResources('PractitionerRole', {
    practitioner: `Practitioner/${practitionerId}`,
    _count: '5',
  });
  return rolesFromPractitionerRole(found[0]);
}

async function findMembership(medplum: MedplumClient, practitionerId: string): Promise<ProjectMembership | undefined> {
  const found = await medplum.searchResources('ProjectMembership', {
    profile: `Practitioner/${practitionerId}`,
    _count: '1',
  });
  return found[0];
}

async function upsertPractitionerRole(medplum: MedplumClient, practitionerId: string, roles: LabRole[]): Promise<void> {
  const found = await medplum.searchResources('PractitionerRole', {
    practitioner: `Practitioner/${practitionerId}`,
    _count: '1',
  });
  const resource: PractitionerRole = {
    ...(found[0] ?? { resourceType: 'PractitionerRole' }),
    resourceType: 'PractitionerRole',
    active: true,
    practitioner: { reference: `Practitioner/${practitionerId}` },
    code: roles.map((code) => ({
      coding: [
        {
          system: STAFF_ROLE_SYSTEM,
          code,
          display: LAB_ROLES.find((role) => role.code === code)?.label ?? code,
        },
      ],
      text: LAB_ROLES.find((role) => role.code === code)?.label ?? code,
    })),
  };
  if (found[0]?.id) {
    await medplum.updateResource({ ...resource, id: found[0].id });
  } else {
    await medplum.createResource(resource);
  }
}

async function upsertPolicy(medplum: MedplumClient, practitionerId: string, roles: LabRole[]) {
  const draft = buildLabAccessPolicy(practitionerId, roles);
  const found = await medplum.searchResources('AccessPolicy', { name: labPolicyName(practitionerId), _count: '1' });
  if (found[0]?.id) {
    return medplum.updateResource({ ...draft, id: found[0].id });
  }
  return medplum.createResource(draft);
}

function practitionerName(practitioner: Practitioner): string {
  return practitioner.name?.[0] ? formatHumanName(practitioner.name[0]) : practitioner.id ?? 'Practitioner';
}
