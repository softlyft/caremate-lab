import { MedplumClient, ReadablePromise, type QueryTypes, type ResourceArray, type WithId } from '@medplum/core';
import type {
  Bundle,
  ExtractResource,
  Identifier,
  Observation,
  Resource,
  ResourceType,
  ServiceRequest,
  Specimen,
} from '@medplum/fhirtypes';
import type { CaremateDesktopBridge, DesktopOutboxItem } from '../../../desktop';
import { assignLocalIds, isLocalId, localId, rewriteReferences, serverIdMap } from './ids';
import { searchLocal } from './query';
import { isNetworkError } from './runtime';

const SYNC_TYPES: ResourceType[] = [
  'Patient',
  'ServiceRequest',
  'Specimen',
  'Observation',
  'Invoice',
  'DiagnosticReport',
  'ChargeItem',
  'ActivityDefinition',
  'Organization',
  'Practitioner',
  'PractitionerRole',
  'Bot',
];

export class DesktopMedplumClient extends MedplumClient {
  private syncing = false;

  constructor(
    options: ConstructorParameters<typeof MedplumClient>[0],
    private readonly bridge: CaremateDesktopBridge
  ) {
    super(options);
  }

  startSync(): void {
    const run = (): void => {
      void this.syncNow();
    };
    run();
    window.setInterval(run, 15000);
    window.addEventListener('online', run);
    window.addEventListener('offline', () => {
      void this.bridge.setOnline(false);
    });
  }

  async syncNow(): Promise<void> {
    if (this.syncing) {
      return;
    }
    this.syncing = true;
    try {
      const online = await this.probe();
      await this.bridge.setOnline(online);
      if (!online || !this.getProfile()) {
        return;
      }
      await this.replayOutbox();
      await this.pullChanges();
      await this.bridge.setMeta('lastSync', new Date().toISOString());
    } finally {
      this.syncing = false;
    }
  }

  override getProfile(): ReturnType<MedplumClient['getProfile']> {
    const profile = super.getProfile();
    if (profile) {
      void this.bridge.upsert(profile);
      void this.bridge.setMeta('profile', JSON.stringify(profile));
    }
    return profile;
  }

  override searchResources<RT extends ResourceType>(
    resourceType: RT,
    query?: QueryTypes,
    options?: Parameters<MedplumClient['searchResources']>[2]
  ): ReadablePromise<ResourceArray<WithId<ExtractResource<RT>>>> {
    return new ReadablePromise(this.searchResourcesLocal(resourceType, query, options));
  }

  override search<RT extends ResourceType>(
    resourceType: RT,
    query?: QueryTypes,
    options?: Parameters<MedplumClient['search']>[2]
  ): ReadablePromise<Bundle<WithId<ExtractResource<RT>>>> {
    return new ReadablePromise(this.searchLocalBundle(resourceType, query, options));
  }

  override readResource<RT extends ResourceType>(
    resourceType: RT,
    id: string,
    options?: Parameters<MedplumClient['readResource']>[2]
  ): ReadablePromise<WithId<ExtractResource<RT>>> {
    return new ReadablePromise(this.readResourceLocal(resourceType, id, options));
  }

  private async searchResourcesLocal<RT extends ResourceType>(
    resourceType: RT,
    query?: QueryTypes,
    options?: Parameters<MedplumClient['searchResources']>[2]
  ): Promise<ResourceArray<WithId<ExtractResource<RT>>>> {
    try {
      const found = await super.searchResources(resourceType, query, options);
      await this.cacheAll(found);
      await this.bridge.setOnline(true);
      return found;
    } catch (error) {
      if (!(await this.useLocal(error))) {
        throw error;
      }
      return searchLocal(await this.resources(resourceType), query) as ResourceArray<WithId<ExtractResource<RT>>>;
    }
  }

  private async searchLocalBundle<RT extends ResourceType>(
    resourceType: RT,
    query?: QueryTypes,
    options?: Parameters<MedplumClient['search']>[2]
  ): Promise<Bundle<WithId<ExtractResource<RT>>>> {
    try {
      const bundle = await super.search(resourceType, query, options);
      await this.cacheAll((bundle.entry ?? []).flatMap((entry) => (entry.resource ? [entry.resource] : [])));
      await this.bridge.setOnline(true);
      return bundle;
    } catch (error) {
      if (!(await this.useLocal(error))) {
        throw error;
      }
      const found = searchLocal(await this.resources(resourceType), query) as WithId<ExtractResource<RT>>[];
      const summary =
        query && typeof query === 'object' && !Array.isArray(query) && !(query instanceof URLSearchParams)
          ? (query as { _summary?: string })._summary
          : undefined;
      return {
        resourceType: 'Bundle',
        type: 'searchset',
        total: found.length,
        entry: summary === 'count' ? [] : found.map((resource) => ({ resource })),
      };
    }
  }

  private async readResourceLocal<RT extends ResourceType>(
    resourceType: RT,
    id: string,
    options?: Parameters<MedplumClient['readResource']>[2]
  ): Promise<WithId<ExtractResource<RT>>> {
    const mapped = await this.bridge.mappedId(id);
    const readId = mapped?.id ?? id;
    try {
      const resource = await super.readResource(resourceType, readId, options);
      await this.bridge.upsert(resource);
      await this.bridge.setOnline(true);
      return resource;
    } catch (error) {
      if (!(await this.useLocal(error))) {
        throw error;
      }
      const local = (await this.bridge.get(resourceType, id)) ?? (await this.bridge.get(resourceType, readId));
      if (!local) {
        throw error;
      }
      return local as WithId<ExtractResource<RT>>;
    }
  }

  override async createResource<T extends Resource>(
    resource: T,
    options?: Parameters<MedplumClient['createResource']>[1]
  ): Promise<WithId<T>> {
    try {
      const saved = await super.createResource(resource, options);
      await this.bridge.upsert(saved);
      await this.bridge.setOnline(true);
      return saved;
    } catch (error) {
      if (!(await this.useLocal(error))) {
        throw error;
      }
      const local = {
        ...resource,
        id: resource.id && isLocalId(resource.id) ? resource.id : localId(),
        meta: { ...resource.meta, lastUpdated: new Date().toISOString() },
      } as WithId<T>;
      await this.bridge.upsert(local);
      await this.queue({ kind: 'create', payload: local });
      return local;
    }
  }

  override async updateResource<T extends Resource>(
    resource: T,
    options?: Parameters<MedplumClient['updateResource']>[1]
  ): Promise<WithId<T>> {
    try {
      const saved = await super.updateResource(await this.withServerId(resource), options);
      await this.bridge.upsert(saved);
      await this.bridge.setOnline(true);
      return saved;
    } catch (error) {
      if (!(await this.useLocal(error))) {
        throw error;
      }
      const local = {
        ...resource,
        id: resource.id ?? localId(),
        meta: { ...resource.meta, lastUpdated: new Date().toISOString() },
      } as WithId<T>;
      await this.bridge.upsert(local);
      await this.queue({ kind: 'update', payload: local });
      return local;
    }
  }

  override async createResourceIfNoneExist<T extends Resource>(
    resource: T,
    query: string,
    options?: Parameters<MedplumClient['createResourceIfNoneExist']>[2]
  ): Promise<WithId<T>> {
    try {
      const saved = await super.createResourceIfNoneExist(resource, query, options);
      await this.bridge.upsert(saved);
      await this.bridge.setOnline(true);
      return saved;
    } catch (error) {
      if (!(await this.useLocal(error))) {
        throw error;
      }
      const existing = searchLocal(await this.resources(resource.resourceType), query)[0] as WithId<T> | undefined;
      if (existing) {
        return existing;
      }
      return this.createResource(resource);
    }
  }

  override async executeBatch(
    bundle: Bundle,
    options?: Parameters<MedplumClient['executeBatch']>[1]
  ): Promise<Bundle> {
    try {
      const saved = await super.executeBatch(bundle, options);
      await this.cacheAll((saved.entry ?? []).flatMap((entry) => (entry.resource ? [entry.resource] : [])));
      await this.bridge.setOnline(true);
      return saved;
    } catch (error) {
      if (!(await this.useLocal(error))) {
        throw error;
      }
      const assigned = assignLocalIds(bundle);
      await this.cacheAll(assigned.created);
      await this.queue({ kind: 'batch', payload: assigned.created });
      return assigned.bundle;
    }
  }

  override async executeBot(
    id: string | Identifier,
    body: unknown,
    contentType?: string,
    options?: Parameters<MedplumClient['executeBot']>[3]
  ): Promise<unknown> {
    try {
      const result = await super.executeBot(id, body, contentType, options);
      await this.cacheUnknown(result);
      await this.bridge.setOnline(true);
      this.invalidateSearches('Observation');
      this.invalidateSearches('Specimen');
      this.invalidateSearches('ServiceRequest');
      this.invalidateSearches('DiagnosticReport');
      return result;
    } catch (error) {
      if (!(await this.useLocal(error))) {
        throw error;
      }
      return this.executeBotLocally(body);
    }
  }

  private async executeBotLocally(body: unknown): Promise<unknown> {
    const input = body as {
      action?: string;
      orderId?: string;
      testId?: string;
      specimens?: Specimen[];
      observation?: Observation;
    };
    if (input.action === 'releaseReport') {
      throw new Error('Connect to the internet to release a report.');
    }
    if (input.action === 'collectSpecimens') {
      const specimens: Specimen[] = [];
      for (const draft of input.specimens ?? []) {
        specimens.push(await this.createResource(draft));
      }
      return { specimens };
    }
    if (input.action === 'saveResult' && input.observation && input.testId) {
      const observation = await this.createResource(input.observation);
      const test = (await this.bridge.get('ServiceRequest', input.testId)) as ServiceRequest | undefined;
      if (test) {
        await this.updateResource(withLocalTestStatus(test, 'result-entered'));
      }
      return observation;
    }
    throw new Error('This action needs an internet connection.');
  }

  private async replayOutbox(): Promise<void> {
    const items = (await this.bridge.outbox()).filter((item) => item.status === 'pending');
    for (const item of items) {
      try {
        await this.replay(item);
        await this.bridge.removeOutbox(item.id);
      } catch (error) {
        if (isNetworkError(error)) {
          await this.bridge.setOnline(false);
          return;
        }
        await this.bridge.updateOutbox({
          ...item,
          status: 'conflict',
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  private async replay(item: DesktopOutboxItem): Promise<void> {
    const ids = await this.currentIdMap();
    if (item.kind === 'create') {
      const local = rewriteReferences(item.payload as Resource, ids);
      const saved = await super.createResource(stripLocalId(local));
      await this.remember(local, saved);
      return;
    }
    if (item.kind === 'update') {
      const local = rewriteReferences(item.payload as Resource, ids);
      const saved = await super.updateResource(local);
      await this.bridge.upsert(saved);
      return;
    }
    if (item.kind === 'batch') {
      const created = rewriteReferences(item.payload as Resource[], ids);
      for (const resource of created) {
        const saved = await super.createResource(stripLocalId(resource));
        await this.remember(resource, saved);
      }
      return;
    }
    if (item.kind === 'bot') {
      await super.executeBot((item.payload as { id: string }).id, (item.payload as { body: unknown }).body);
    }
  }

  private async pullChanges(): Promise<void> {
    const lastSync = await this.bridge.getMeta('lastSync');
    for (const resourceType of SYNC_TYPES) {
      const query = lastSync
        ? { _lastUpdated: `gt${lastSync}`, _count: '200', _sort: '-_lastUpdated' }
        : { _count: '200', _sort: '-_lastUpdated' };
      const found = await super.searchResources(resourceType, query);
      await this.cacheAll(found);
    }
  }

  private async remember(local: Resource, saved: Resource): Promise<void> {
    await this.bridge.upsert(saved);
    if (local.id && saved.id && local.id !== saved.id) {
      await this.bridge.mapId(local.id, saved.resourceType, saved.id);
      const ids = serverIdMap(local, saved);
      for (const resourceType of SYNC_TYPES) {
        for (const resource of await this.resources(resourceType)) {
          await this.bridge.upsert(rewriteReferences(resource, ids));
        }
      }
    }
  }

  private async currentIdMap(): Promise<Map<string, string>> {
    const ids = new Map<string, string>();
    for (const resourceType of SYNC_TYPES) {
      for (const resource of await this.resources(resourceType)) {
        if (resource.id && isLocalId(resource.id)) {
          const mapped = await this.bridge.mappedId(resource.id);
          if (mapped) {
            ids.set(resource.id, mapped.id);
            ids.set(`${resource.resourceType}/${resource.id}`, `${mapped.resourceType}/${mapped.id}`);
          }
        }
      }
    }
    return ids;
  }

  private async withServerId<T extends Resource>(resource: T): Promise<T> {
    if (!resource.id) {
      return resource;
    }
    const mapped = await this.bridge.mappedId(resource.id);
    return mapped ? { ...resource, id: mapped.id } : resource;
  }

  private async queue(item: Pick<DesktopOutboxItem, 'kind' | 'payload'>): Promise<void> {
    await this.bridge.enqueue({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      status: 'pending',
      ...item,
    });
  }

  private async cacheAll(resources: Resource[]): Promise<void> {
    for (const resource of resources) {
      if (resource.id) {
        await this.bridge.upsert(resource);
      }
    }
  }

  private async cacheUnknown(value: unknown): Promise<void> {
    if (value && typeof value === 'object' && 'resourceType' in value) {
      await this.bridge.upsert(value);
    }
    if (value && typeof value === 'object' && 'specimens' in value) {
      await this.cacheAll(((value as { specimens?: Resource[] }).specimens ?? []) as Resource[]);
    }
  }

  private async resources(resourceType: string): Promise<Resource[]> {
    return (await this.bridge.list(resourceType)) as Resource[];
  }

  private async useLocal(error: unknown): Promise<boolean> {
    if (!isNetworkError(error) && (await this.probe())) {
      return false;
    }
    await this.bridge.setOnline(false);
    return true;
  }

  private async probe(): Promise<boolean> {
    if (!navigator.onLine) {
      return false;
    }
    try {
      const base = this.getBaseUrl();
      const response = await fetch(new URL('healthcheck', base), { method: 'GET' });
      return response.ok;
    } catch {
      return false;
    }
  }
}

function stripLocalId<T extends Resource>(resource: T): T {
  if (!isLocalId(resource.id)) {
    return resource;
  }
  const { id: _id, ...rest } = resource;
  return rest as T;
}

function withLocalTestStatus(test: ServiceRequest, status: string): ServiceRequest {
  return {
    ...test,
    category: [
      ...(test.category ?? []).filter((item) => !item.coding?.some((coding) => coding.system === 'urn:caremate:lab:test-status')),
      { coding: [{ system: 'urn:caremate:lab:test-status', code: status }] },
    ],
  };
}
