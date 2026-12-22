import { describe, expect, it } from 'vitest';
import {
  addressIdSchema,
  createAddressInputSchema,
  updateAddressInputSchema,
  updateProfileInputSchema,
} from '@/lib/validators/profile';

describe('profile & address validators', () => {
  it('accepts valid profile updates and normalizes phone number', () => {
    const parsed = updateProfileInputSchema.parse({
      fullName: 'Raka Pratama',
      phoneWa: '0812-3456-7890',
      businessName: '  Kopi Pagi  ',
      defaultGrind: 'Giling Medium',
      defaultCourier: 'gosend',
    });

    expect(parsed).toEqual({
      fullName: 'Raka Pratama',
      phoneWa: '6281234567890',
      businessName: 'Kopi Pagi',
      defaultGrind: 'Giling Medium',
      defaultCourier: 'gosend',
    });
  });

  it('converts empty phoneWa and businessName to null', () => {
    const parsed = updateProfileInputSchema.parse({
      phoneWa: '',
      businessName: '   ',
      defaultGrind: null,
      defaultCourier: null,
    });

    expect(parsed.phoneWa).toBeNull();
    expect(parsed.businessName).toBeNull();
    expect(parsed.defaultGrind).toBeNull();
    expect(parsed.defaultCourier).toBeNull();
  });

  it('rejects privilege escalation keys via strict schema', () => {
    expect(() =>
      updateProfileInputSchema.parse({
        fullName: 'Attacker',
        role: 'owner',
      }),
    ).toThrow();

    expect(() =>
      updateProfileInputSchema.parse({
        memberStatus: 'active',
      }),
    ).toThrow();
  });

  it('validates saved address creation and normalizes recipientWa', () => {
    const parsed = createAddressInputSchema.parse({
      label: 'Kedai',
      recipientName: 'Budi Santoso',
      recipientWa: '0813 2755 9999',
      address: 'Jl. Jenderal Soedirman No. 12',
      city: 'Purwokerto Utara',
      postalCode: '53171',
      deliveryNote: 'Titip kasir',
      isDefault: true,
    });

    expect(parsed.recipientWa).toBe('6281327559999');
    expect(parsed.isDefault).toBe(true);
  });

  it('rejects short city or address and invalid UUIDs', () => {
    expect(
      createAddressInputSchema.safeParse({
        label: 'Rumah',
        recipientName: 'Budi',
        recipientWa: '081234567890',
        address: 'Jl',
        city: 'Pwt',
      }).success,
    ).toBe(false);

    expect(
      updateAddressInputSchema.safeParse({
        city: 'a',
      }).success,
    ).toBe(false);

    expect(addressIdSchema.safeParse('not-a-uuid').success).toBe(false);
    expect(
      addressIdSchema.safeParse('550e8400-e29b-41d4-a716-446655440000').success,
    ).toBe(true);
  });

  it('rejects empty PATCH bodies for profile and address updates', () => {
    expect(updateProfileInputSchema.safeParse({}).success).toBe(false);
    expect(updateAddressInputSchema.safeParse({}).success).toBe(false);
  });
});
