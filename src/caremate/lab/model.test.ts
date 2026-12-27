import type { Invoice } from '@medplum/fhirtypes';
import { describe, expect, test } from 'vitest';
import { code39Bars } from './barcode';
import {
  applyPayment,
  buildOrderRequest,
  catalogueChanged,
  chargeTotal,
  deriveOrderStatus,
  createTrackingNumber,
  escapeHtml,
  invoiceBalance,
  nextCatalogueVersion,
  paymentError,
  releaseReport,
  selectionWork,
  suggestFlag,
  type CatalogueDraft,
} from './model';

const testItem = (id: string, price: string, overrides: Partial<CatalogueDraft> = {}): CatalogueDraft => ({
  id,
  version: '1',
  code: id,
  name: id,
  kind: 'test',
  department: 'Haematology',
  specimenType: 'Blood',
  container: 'EDTA',
  method: '',
  unit: 'g/dL',
  referenceText: '3-5',
  tatMinutes: '60',
  price,
  resultKind: 'quantitative',
  members: [],
  active: true,
  ...overrides,
});

describe('laboratory orders', () => {
  test('charges a priced panel once and still performs each member test', () => {
    const fbc = testItem('fbc', '1500');
    const esr = testItem('esr', '800');
    const panel = testItem('panel', '2000', { kind: 'panel', name: 'Well person', members: ['fbc', 'esr'] });
    const work = selectionWork([fbc, esr, panel], ['panel'], 'NGN');

    expect(work.tests.map((item) => item.id)).toEqual(['fbc', 'esr']);
    expect(work.lines).toEqual([{ key: 'panel', name: 'Well person', amount: 2000, currency: 'NGN' }]);
    expect(chargeTotal(work.lines)).toBe(2000);
  });

  test('keeps order, specimen, and test status separate', () => {
    expect(
      deriveOrderStatus(
        [
          { id: 'a', status: 'pending' },
          { id: 'b', status: 'pending' },
        ],
        [{ status: 'collected', testIds: ['a'] }]
      )
    ).toBe('partially-collected');
    expect(
      deriveOrderStatus(
        [
          { id: 'a', status: 'verified' },
          { id: 'b', status: 'awaiting-verification' },
        ],
        [{ status: 'accepted', testIds: ['a', 'b'] }]
      )
    ).toBe('in-progress');
    expect(deriveOrderStatus([{ id: 'a', status: 'verified' }], [{ status: 'accepted', testIds: ['a'] }])).toBe(
      'completed'
    );
  });

  test('records a partial payment without clearing the balance', () => {
    const invoice: Invoice = {
      resourceType: 'Invoice',
      status: 'issued',
      totalNet: { value: 2000, currency: 'NGN' },
    };
    expect(paymentError(2000, 2500)).toMatch(/more than the balance/);
    const paid = applyPayment(invoice, {
      id: 'pay-1',
      method: 'cash',
      amount: 500,
      currency: 'NGN',
      reference: 'RCPT-1',
      paidAt: '2026-12-04T10:00:00.000Z',
      voided: false,
    });
    expect(invoiceBalance(paid)).toBe(1500);
    expect(paid.status).toBe('issued');
  });

  test('an amended report keeps the released copy', () => {
    const first = releaseReport(undefined, {
      html: '<p>first</p>',
      data: 'Zmlyc3Q=',
      when: '2026-12-04T10:00:00.000Z',
      patient: { reference: 'Patient/1' },
      order: { reference: 'ServiceRequest/1' },
      specimens: [],
      results: [],
    });
    const amended = releaseReport(first, {
      html: '<p>second</p>',
      data: 'c2Vjb25k',
      when: '2026-12-04T11:00:00.000Z',
      patient: { reference: 'Patient/1' },
      order: { reference: 'ServiceRequest/1' },
      specimens: [],
      results: [],
      reason: 'Rechecked glucose',
    });
    expect(amended.status).toBe('amended');
    expect(amended.presentedForm?.map((item) => item.data)).toEqual(['Zmlyc3Q=', 'c2Vjb25k']);
    expect(() =>
      releaseReport(first, {
        html: '<p>x</p>',
        data: 'eA==',
        when: '2026-12-04T11:00:00.000Z',
        patient: { reference: 'Patient/1' },
        order: { reference: 'ServiceRequest/1' },
        specimens: [],
        results: [],
      })
    ).toThrow(/reason/);
  });

  test('versions a catalogue item when the price changes and suggests a numeric flag', () => {
    const current = testItem('glucose', '1000');
    expect(catalogueChanged(current, { ...current, price: '1200' })).toBe(true);
    expect(nextCatalogueVersion('3', true)).toBe('4');
    expect(suggestFlag('9', '3-5')).toBe('high');
    expect(suggestFlag('4', '3-5')).toBe('normal');
    expect(escapeHtml('<script>')).toBe('&lt;script&gt;');
  });

  test('a placed order is not a clinical visit', () => {
    const order = buildOrderRequest({
      patient: { resourceType: 'Patient', id: 'patient-1' },
      patientName: 'Ada Okeke',
      source: 'walk-in',
      referral: '',
      note: 'Fasting',
      priority: 'routine',
      orderNumber: 'O-1',
      authoredOn: '2026-12-04T09:00:00.000Z',
    });
    expect(order.resourceType).toBe('ServiceRequest');
    expect(order.status).toBe('active');
    expect(JSON.stringify(order)).not.toContain('Encounter');
  });

  test('includes the desktop device code in tracking numbers', () => {
    const value = createTrackingNumber('O', new Date('2026-12-25T08:00:00.000Z'), 'k7m2');
    expect(value.startsWith('O-K7M2-20261225-')).toBe(true);
    expect(createTrackingNumber('A', new Date('2026-12-25T08:00:00.000Z')).startsWith('A-20261225-')).toBe(true);
  });

  test('prints a Code 39 accession with start and stop bars', () => {
    const label = code39Bars('A-1');
    expect(label.bars.length).toBeGreaterThan(10);
    expect(label.width).toBeGreaterThan(40);
    expect(() => code39Bars('ä')).toThrow(/Cannot print/);
  });
});
