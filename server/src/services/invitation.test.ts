import { describe, expect, it } from 'vitest';
import { AppError } from '../lib/errors.js';
import {
  assertInvitationUsable,
  buildInvitationUrl,
  generateInvitationToken,
  getInvitationStatus,
  hashInvitationToken,
} from './invitation.js';

const now = new Date('2026-07-15T12:00:00.000Z');

describe('invitation tokens', () => {
  it('stores a deterministic hash instead of the raw token', () => {
    const token = generateInvitationToken();
    const tokenHash = hashInvitationToken(token);

    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenHash).not.toContain(token);
    expect(hashInvitationToken(token)).toBe(tokenHash);
  });

  it('uses the Vaultline production subdomain for production invitations', () => {
    const url = buildInvitationUrl('invite-token', { NODE_ENV: 'production' });

    expect(url).toBe('https://vaultline.thejumpvault.com/accept-invite?token=invite-token');
  });

  it('rejects expired invitations', () => {
    const invitation = {
      acceptedAt: null,
      revokedAt: null,
      expiresAt: new Date(now.getTime() - 1),
    };

    expect(getInvitationStatus(invitation, now)).toBe('expired');
    expect(() => assertInvitationUsable(invitation, now)).toThrowError(AppError);
  });

  it('rejects an invitation after its first use', () => {
    const invitation = {
      acceptedAt: new Date(now.getTime() - 1),
      revokedAt: null,
      expiresAt: new Date(now.getTime() + 60_000),
    };

    expect(getInvitationStatus(invitation, now)).toBe('accepted');
    expect(() => assertInvitationUsable(invitation, now)).toThrowError(
      expect.objectContaining({ code: 'INVALID_INVITATION' })
    );
  });

  it('accepts a pending, unexpired invitation', () => {
    const invitation = {
      acceptedAt: null,
      revokedAt: null,
      expiresAt: new Date(now.getTime() + 60_000),
    };

    expect(() => assertInvitationUsable(invitation, now)).not.toThrow();
  });
});
