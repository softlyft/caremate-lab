import type { Bundle, Resource } from '@medplum/fhirtypes';

export function localId(): string {
  return `local-${crypto.randomUUID()}`;
}

export function isLocalId(id: string | undefined): boolean {
  return Boolean(id?.startsWith('local-'));
}

export function rewriteReferences<T>(value: T, ids: Map<string, string>): T {
  return rewriteValue(value, ids) as T;
}

export function assignLocalIds(bundle: Bundle): { bundle: Bundle; created: Resource[] } {
  const created: Resource[] = [];
  const fullUrlIds = new Map<string, string>();
  const entry = (bundle.entry ?? []).map((item) => {
    const resource = item.resource ? ({ ...item.resource } as Resource) : undefined;
    if (!resource) {
      return item;
    }
    const id = resource.id && !isLocalId(resource.id) ? resource.id : localId();
    resource.id = id;
    resource.meta = { ...resource.meta, lastUpdated: new Date().toISOString() };
    if (item.fullUrl) {
      fullUrlIds.set(item.fullUrl, `${resource.resourceType}/${id}`);
    }
    created.push(resource);
    return { ...item, resource };
  });
  const rewritten = entry.map((item) => ({
    ...item,
    resource: item.resource ? rewriteFullUrls(item.resource, fullUrlIds) : item.resource,
  }));
  return {
    bundle: {
      ...bundle,
      type: 'transaction-response',
      entry: rewritten.map((item) => ({
        resource: item.resource,
        response: { status: '201 Created', location: item.resource ? `${item.resource.resourceType}/${item.resource.id}` : undefined },
      })),
    },
    created: rewritten.flatMap((item) => (item.resource ? [item.resource] : [])),
  };
}

function rewriteFullUrls<T>(value: T, ids: Map<string, string>): T {
  return rewriteValue(value, ids) as T;
}

function rewriteValue(value: unknown, ids: Map<string, string>): unknown {
  if (typeof value === 'string') {
    return ids.get(value) ?? value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteValue(item, ids));
  }
  if (value && typeof value === 'object') {
    const next: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      next[key] = rewriteValue(entry, ids);
    }
    if (typeof next.reference === 'string') {
      const mapped = ids.get(next.reference);
      if (mapped) {
        next.reference = mapped;
      } else if (next.reference.includes('/local-')) {
        const local = next.reference.slice(next.reference.indexOf('/') + 1);
        const server = ids.get(local);
        if (server) {
          next.reference = `${next.reference.slice(0, next.reference.indexOf('/'))}/${server}`;
        }
      }
    }
    return next;
  }
  return value;
}

export function serverIdMap(local: Resource, server: Resource): Map<string, string> {
  const ids = new Map<string, string>();
  if (local.id && server.id) {
    ids.set(local.id, server.id);
    ids.set(`${local.resourceType}/${local.id}`, `${server.resourceType}/${server.id}`);
  }
  return ids;
}
