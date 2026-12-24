export const LAB_BOT_SYSTEM = 'urn:caremate:lab:bot';
export const LAB_BOT_VALUE = 'workflow';

export const LAB_BOT_SOURCE = `
const STAFF_ROLE_SYSTEM = 'urn:caremate:lab:staff-role';
const ORDER_STATUS_SYSTEM = 'urn:caremate:lab:order-status';
const TEST_STATUS_SYSTEM = 'urn:caremate:lab:test-status';
const SPECIMEN_STATUS_SYSTEM = 'urn:caremate:lab:specimen-status';
const LAB_ROLE_SYSTEM = 'urn:caremate:lab:role';

exports.handler = async function (medplum, event) {
  const input = event.input || {};
  const roles = await requesterRoles(medplum, event.requester);
  if (input.action === 'collectSpecimens') {
    requireRole(roles, ['administrator', 'collector']);
    return collectSpecimens(medplum, input);
  }
  if (input.action === 'saveResult') {
    requireRole(roles, ['administrator', 'scientist']);
    return saveResult(medplum, input);
  }
  if (input.action === 'releaseReport') {
    requireRole(roles, ['administrator', 'verifier']);
    return releaseReport(medplum, input);
  }
  throw new Error('Unknown laboratory action.');
};

async function requesterRoles(medplum, requester) {
  const reference = requester && requester.reference;
  if (!reference || reference.indexOf('Practitioner/') !== 0) {
    throw new Error('Only laboratory staff can run this action.');
  }
  const found = await medplum.searchResources('PractitionerRole', { practitioner: reference, _count: '5' });
  const codes = [];
  for (const role of found) {
    for (const concept of role.code || []) {
      for (const coding of concept.coding || []) {
        if (coding.system === STAFF_ROLE_SYSTEM && coding.code) {
          codes.push(coding.code);
        }
      }
    }
  }
  if (codes.length > 0) {
    return codes;
  }
  const memberships = await medplum.searchResources('ProjectMembership', { profile: reference, _count: '1' });
  if (memberships[0] && memberships[0].admin) {
    return ['administrator'];
  }
  throw new Error('No laboratory role is assigned to this account.');
}

function requireRole(roles, allowed) {
  if (!roles.some(function (role) { return allowed.indexOf(role) !== -1; })) {
    throw new Error('Your laboratory role does not include this action.');
  }
}

function categoryValue(categories, system) {
  for (const category of categories || []) {
    for (const coding of category.coding || []) {
      if (coding.system === system) {
        return coding.code;
      }
    }
  }
  return undefined;
}

function identifierValue(identifiers, system) {
  for (const identifier of identifiers || []) {
    if (identifier.system === system) {
      return identifier.value;
    }
  }
  return undefined;
}

function orderStatus(order) {
  return categoryValue(order.category, ORDER_STATUS_SYSTEM) || order.status;
}

function testStatus(test) {
  return categoryValue(test.category, TEST_STATUS_SYSTEM) || 'pending';
}

function specimenStatus(specimen) {
  return identifierValue(specimen.identifier, SPECIMEN_STATUS_SYSTEM) || 'expected';
}

function withCategory(categories, system, code) {
  const rest = (categories || []).filter(function (category) {
    return !(category.coding || []).some(function (coding) { return coding.system === system; });
  });
  return rest.concat([{ coding: [{ system: system, code: code }], text: code }]);
}

async function loadOrder(medplum, orderId) {
  const order = await medplum.readResource('ServiceRequest', orderId);
  if (categoryValue(order.category, LAB_ROLE_SYSTEM) !== 'order') {
    throw new Error('The laboratory order was not found.');
  }
  if (orderStatus(order) === 'cancelled') {
    throw new Error('This order is cancelled.');
  }
  const tests = await medplum.searchResources('ServiceRequest', { 'based-on': 'ServiceRequest/' + orderId, _count: '50' });
  return { order: order, tests: tests };
}

async function collectSpecimens(medplum, input) {
  const loaded = await loadOrder(medplum, input.orderId);
  const created = [];
  for (const specimen of input.specimens || []) {
    if (specimenStatus(specimen) !== 'collected') {
      throw new Error('A new specimen must start as collected.');
    }
    const testIds = (specimen.request || []).map(function (request) {
      return (request.reference || '').replace('ServiceRequest/', '');
    });
    const belongs = testIds.every(function (id) {
      return loaded.tests.some(function (test) { return test.id === id; });
    });
    if (!belongs || testIds.length === 0) {
      throw new Error('A specimen must belong to this order.');
    }
    created.push(await medplum.createResource(specimen));
  }
  if (created.length === 0) {
    throw new Error('No specimens were collected.');
  }
  await syncOrder(medplum, loaded.order, loaded.tests);
  return { specimens: created };
}

async function saveResult(medplum, input) {
  const loaded = await loadOrder(medplum, input.orderId);
  const test = loaded.tests.find(function (item) { return item.id === input.testId; });
  if (!test) {
    throw new Error('This test cannot be updated.');
  }
  if (testStatus(test) === 'cancelled') {
    throw new Error('This test is cancelled.');
  }
  const observation = input.observation;
  if (!observation || observation.resourceType !== 'Observation') {
    throw new Error('Enter the result.');
  }
  const specimenId = ((observation.specimen && observation.specimen.reference) || '').replace('Specimen/', '');
  if (!specimenId) {
    throw new Error('Accept the specimen before entering a result.');
  }
  const specimen = await medplum.readResource('Specimen', specimenId);
  const status = specimenStatus(specimen);
  if (status !== 'accepted' && status !== 'processing') {
    throw new Error('Accept the specimen before entering a result.');
  }
  const previous = input.observationId ? await medplum.readResource('Observation', input.observationId) : undefined;
  if (previous && (previous.status === 'final' || previous.status === 'corrected' || previous.status === 'amended')) {
    if (observation.status !== 'corrected' || !(observation.note || []).length) {
      throw new Error('Enter a reason for the correction.');
    }
  } else if (observation.status !== 'preliminary') {
    throw new Error('A new result must be saved as preliminary.');
  }
  const saved = previous && previous.id
    ? await medplum.updateResource(Object.assign({}, observation, { id: previous.id }))
    : await medplum.createResource(observation);
  const updatedTest = Object.assign({}, test, {
    status: 'active',
    category: withCategory(test.category, TEST_STATUS_SYSTEM, 'result-entered'),
  });
  await medplum.updateResource(updatedTest);
  await syncOrder(medplum, loaded.order, loaded.tests.map(function (item) {
    return item.id === test.id ? updatedTest : item;
  }));
  return saved;
}

async function releaseReport(medplum, input) {
  const loaded = await loadOrder(medplum, input.orderId);
  const live = loaded.tests.filter(function (test) { return testStatus(test) !== 'cancelled'; });
  if (live.length === 0 || live.some(function (test) { return testStatus(test) !== 'verified'; })) {
    throw new Error('Verify every result before releasing the report.');
  }
  const report = input.report;
  if (!report || report.resourceType !== 'DiagnosticReport' || !(report.presentedForm || []).length) {
    throw new Error('The report copy is missing.');
  }
  if (input.reportId) {
    if (report.status !== 'amended') {
      throw new Error('An amended report must keep the previous copy.');
    }
    return medplum.updateResource(Object.assign({}, report, { id: input.reportId }));
  }
  if (report.status !== 'final') {
    throw new Error('A first report must be released as final.');
  }
  return medplum.createResource(report);
}

async function syncOrder(medplum, order, tests) {
  const live = tests.filter(function (test) { return testStatus(test) !== 'cancelled'; });
  let status = 'placed';
  if (live.length > 0 && live.every(function (test) { return testStatus(test) === 'verified'; })) {
    status = 'completed';
  } else if (live.some(function (test) { return testStatus(test) !== 'pending'; })) {
    status = 'in-progress';
  }
  if (orderStatus(order) === status) {
    return;
  }
  await medplum.updateResource(Object.assign({}, order, {
    status: status === 'completed' ? 'completed' : 'active',
    category: withCategory(order.category, ORDER_STATUS_SYSTEM, status),
  }));
}
`;
