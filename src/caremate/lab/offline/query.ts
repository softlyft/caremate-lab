import type { Resource } from '@medplum/fhirtypes';

export type SearchQuery = Record<string, string | string[] | undefined>;

export function normalizeQuery(query: unknown): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (!query) {
    return result;
  }
  if (typeof query === 'string') {
    return normalizeQuery(new URLSearchParams(query.startsWith('?') ? query.slice(1) : query));
  }
  if (query instanceof URLSearchParams) {
    for (const [key, value] of query.entries()) {
      result[key] = [...(result[key] ?? []), value];
    }
    return result;
  }
  if (Array.isArray(query)) {
    for (const pair of query) {
      if (Array.isArray(pair) && pair.length >= 2) {
        const key = String(pair[0]);
        result[key] = [...(result[key] ?? []), String(pair[1])];
      }
    }
    return result;
  }
  if (typeof query === 'object') {
    for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
      if (value === undefined) {
        continue;
      }
      result[key] = Array.isArray(value) ? value.map(String) : [String(value)];
    }
  }
  return result;
}

export function searchLocal(resources: Resource[], query: unknown): Resource[] {
  const params = normalizeQuery(query);
  const matched = resources.filter((resource) => matches(resource, params));
  const sorted = sortResources(matched, params._sort?.[0]);
  const count = Number(params._count?.[0] ?? sorted.length);
  return Number.isFinite(count) ? sorted.slice(0, count) : sorted;
}

function matches(resource: Resource, params: Record<string, string[]>): boolean {
  for (const [key, values] of Object.entries(params)) {
    if (key.startsWith('_')) {
      if (key === '_id' && !values.includes(resource.id ?? '')) {
        return false;
      }
      continue;
    }
    if (!values.every((value) => matchesParam(resource, key, value))) {
      return false;
    }
  }
  return true;
}

function matchesParam(resource: Resource, key: string, raw: string): boolean {
  const value = raw.trim();
  if (key === 'identifier') {
    return identifiers(resource).some((identifier) => identifierMatches(identifier, value));
  }
  if (key === 'name') {
    return names(resource).some((name) => name.includes(value.toLowerCase()));
  }
  if (key === 'category' || key === 'role') {
    return tokens(resource, key === 'role' ? 'role' : 'category').some((token) => tokenMatches(token, value));
  }
  if (key === 'subject' || key === 'patient' || key === 'practitioner' || key === 'profile') {
    return references(resource, key).includes(value);
  }
  if (key === 'based-on') {
    return basedOn(resource).includes(value);
  }
  if (key === 'status') {
    return value.split(',').includes(String((resource as { status?: string }).status ?? ''));
  }
  if (key === 'authored' || key === 'issued' || key === 'date' || key === '_lastUpdated') {
    return dateMatches(dateValue(resource, key), value);
  }
  if (key === 'title') {
    return String((resource as { title?: string }).title ?? '')
      .toLowerCase()
      .includes(value.toLowerCase());
  }
  return true;
}

function identifiers(resource: Resource): { system?: string; value?: string }[] {
  const item = resource as {
    identifier?: { system?: string; value?: string }[];
    accessionIdentifier?: { system?: string; value?: string };
  };
  return [...(item.identifier ?? []), ...(item.accessionIdentifier ? [item.accessionIdentifier] : [])];
}

function identifierMatches(identifier: { system?: string; value?: string }, query: string): boolean {
  if (query.includes('|')) {
    const [system, value] = query.split('|');
    return (!system || identifier.system === system) && (!value || identifier.value === value);
  }
  return identifier.value === query;
}

function names(resource: Resource): string[] {
  const item = resource as { name?: { text?: string; family?: string; given?: string[] }[] | string; title?: string };
  if (typeof item.name === 'string') {
    return [item.name.toLowerCase()];
  }
  const parts = (item.name ?? []).flatMap((name) => [name.text, name.family, ...(name.given ?? [])]);
  if (item.title) {
    parts.push(item.title);
  }
  return parts.filter(Boolean).map((part) => String(part).toLowerCase());
}

function tokens(resource: Resource, field: 'category' | 'role'): string[] {
  const values = (((resource as unknown as Record<string, unknown>)[field] ?? []) as {
    coding?: { system?: string; code?: string }[];
    text?: string;
  }[]);
  return values.flatMap((value) => [
    ...(value.coding ?? []).map((coding) => `${coding.system ?? ''}|${coding.code ?? ''}`),
    value.text ?? '',
  ]);
}

function tokenMatches(token: string, query: string): boolean {
  if (query.includes('|')) {
    return token === query || token.endsWith(`|${query.split('|')[1]}`);
  }
  return token === query || token.endsWith(`|${query}`) || token.toLowerCase().includes(query.toLowerCase());
}

function references(resource: Resource, key: string): string[] {
  const item = resource as unknown as Record<string, { reference?: string } | { reference?: string }[] | undefined>;
  const field = key === 'patient' ? 'subject' : key;
  const value = item[field];
  if (!value) {
    return [];
  }
  return (Array.isArray(value) ? value : [value]).flatMap((entry) => (entry.reference ? [entry.reference] : []));
}

function basedOn(resource: Resource): string[] {
  const item = resource as { basedOn?: { reference?: string }[]; request?: { reference?: string }[] };
  return [...(item.basedOn ?? []), ...(item.request ?? [])].flatMap((entry) => (entry.reference ? [entry.reference] : []));
}

function dateValue(resource: Resource, key: string): string | undefined {
  const item = resource as unknown as Record<string, unknown> & { meta?: { lastUpdated?: string } };
  if (key === '_lastUpdated') {
    return item.meta?.lastUpdated;
  }
  if (key === 'authored') {
    return typeof item.authoredOn === 'string' ? item.authoredOn : undefined;
  }
  const value = item[key];
  return typeof value === 'string' ? value : undefined;
}

function dateMatches(actual: string | undefined, query: string): boolean {
  if (!actual) {
    return false;
  }
  const prefix = query.slice(0, 2);
  const value = ['ge', 'gt', 'le', 'lt'].includes(prefix) ? query.slice(2) : query;
  if (prefix === 'ge') {
    return actual >= value;
  }
  if (prefix === 'gt') {
    return actual > value;
  }
  if (prefix === 'le') {
    return actual <= value;
  }
  if (prefix === 'lt') {
    return actual < value;
  }
  return actual.startsWith(value);
}

function sortResources(resources: Resource[], sort: string | undefined): Resource[] {
  if (!sort) {
    return resources;
  }
  const descending = sort.startsWith('-');
  const key = descending ? sort.slice(1) : sort;
  return [...resources].sort((left, right) => {
    const compared = String(sortValue(left, key)).localeCompare(String(sortValue(right, key)));
    return descending ? -compared : compared;
  });
}

function sortValue(resource: Resource, key: string): string {
  if (key === '_lastUpdated') {
    return resource.meta?.lastUpdated ?? '';
  }
  if (key === 'authored') {
    return String((resource as { authoredOn?: string }).authoredOn ?? '');
  }
  if (key === 'name' || key === 'title') {
    return names(resource)[0] ?? '';
  }
  return String((resource as unknown as Record<string, unknown>)[key] ?? '');
}
