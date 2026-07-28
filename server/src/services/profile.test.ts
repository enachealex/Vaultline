import { describe, expect, it } from 'vitest';
import { changePasswordSchema, updateProfileSchema } from './profile.js';

describe('updateProfileSchema', () => {
  it('accepts name and/or email updates', () => {
    expect(updateProfileSchema.parse({ name: 'Ada Lovelace' })).toEqual({ name: 'Ada Lovelace' });
    expect(updateProfileSchema.parse({ email: 'Ada@Example.com' })).toEqual({
      email: 'ada@example.com',
    });
    expect(updateProfileSchema.parse({ name: 'Ada', email: 'ada@example.com' })).toEqual({
      name: 'Ada',
      email: 'ada@example.com',
    });
  });

  it('rejects empty payloads and blank names', () => {
    expect(() => updateProfileSchema.parse({})).toThrow();
    expect(() => updateProfileSchema.parse({ name: '   ' })).toThrow();
  });
});

describe('changePasswordSchema', () => {
  it('requires a sufficiently long new password', () => {
    expect(
      changePasswordSchema.parse({
        currentPassword: 'old-password',
        newPassword: 'brand-new-secret',
      })
    ).toEqual({
      currentPassword: 'old-password',
      newPassword: 'brand-new-secret',
    });

    expect(() =>
      changePasswordSchema.parse({
        currentPassword: 'old-password',
        newPassword: 'short',
      })
    ).toThrow();
  });
});
