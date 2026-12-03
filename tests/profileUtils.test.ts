import { describe, it, expect } from 'vitest';
import {
  MAX_PROFILE_NAME_LENGTH,
  calculateNameLength,
  getDisplayName,
  clampNameInput,
  validateProfileName,
} from '../src/lib/profileUtils';

describe('profileUtils (Name & Guardrails)', () => {
  it('allows 30 characters for first and last name together (owner, 2026-12-03)', () => {
    expect(MAX_PROFILE_NAME_LENGTH).toBe(30);
    expect(validateProfileName('Venkatesh', 'Subramanian').isValid).toBe(true);
  });

  describe('calculateNameLength', () => {
    it('calculates length with both first and last name including the single separator space', () => {
      expect(calculateNameLength('Kislaya', 'Agarwal')).toBe(15);
      expect(calculateNameLength('  Kislaya  ', '  Agarwal  ')).toBe(15);
    });

    it('calculates length when only first name is present', () => {
      expect(calculateNameLength('Kislaya', '')).toBe(7);
      expect(calculateNameLength('Kislaya', null)).toBe(7);
    });

    it('calculates length when only last name is present', () => {
      expect(calculateNameLength('', 'Agarwal')).toBe(7);
      expect(calculateNameLength(null, 'Agarwal')).toBe(7);
    });

    it('returns 0 when both are empty or whitespace', () => {
      expect(calculateNameLength('', '')).toBe(0);
      expect(calculateNameLength('   ', '   ')).toBe(0);
    });
  });

  describe('getDisplayName', () => {
    it('returns full name from profile when both first and last name are present', () => {
      const profile = { first_name: 'Kislaya', last_name: 'Agarwal' };
      expect(getDisplayName(profile)).toBe('Kislaya Agarwal');
    });

    it('returns only first name when last name is absent or empty', () => {
      expect(getDisplayName({ first_name: 'Kislaya', last_name: '' })).toBe('Kislaya');
      expect(getDisplayName({ first_name: 'Kislaya', last_name: null })).toBe('Kislaya');
    });

    it('falls back to user metadata when profile is missing or has default "User"', () => {
      const meta = { full_name: 'Kislaya Agarwal' };
      expect(getDisplayName({ first_name: 'User', last_name: '' }, meta)).toBe('Kislaya Agarwal');
      expect(getDisplayName(null, meta)).toBe('Kislaya Agarwal');
    });

    it('falls back to email prefix when metadata is absent', () => {
      expect(getDisplayName(null, null, 'iamkislayaagarwal@gmail.com')).toBe('iamkislayaagarwal');
    });

    it('falls back to "User" when no name or email is present', () => {
      expect(getDisplayName(null, null, null)).toBe('User');
    });
  });

  describe('clampNameInput', () => {
    const long = 'a'.repeat(22); // with "Kislaya" and the space this is exactly 30

    it('allows text up to 30 characters in all', () => {
      const res = clampNameInput(long, 'Kislaya', 'last');
      expect(res.text).toBe(long);
      expect(res.limitReached).toBe(false);
    });

    it('clamps either field and reports limitReached past 30', () => {
      expect(clampNameInput(`${long}x`, 'Kislaya', 'last')).toEqual({ text: long, limitReached: true });
      expect(clampNameInput(`${long}x`, 'Kislaya', 'first')).toEqual({ text: long, limitReached: true });
    });

    it('allows a single name up to 30 characters, then no second name', () => {
      const full = 'b'.repeat(30);
      expect(clampNameInput(full, '', 'first')).toEqual({ text: full, limitReached: false });
      expect(clampNameInput(`${full}b`, '', 'first')).toEqual({ text: full, limitReached: true });
      expect(clampNameInput('A', full, 'last')).toEqual({ text: '', limitReached: true });
    });
  });

  describe('validateProfileName', () => {
    it('validates benchmark name "Kislaya Agarwal" successfully', () => {
      const res = validateProfileName('Kislaya', 'Agarwal');
      expect(res.isValid).toBe(true);
      expect(res.error).toBeNull();
    });

    it('rejects empty first name', () => {
      const res = validateProfileName('', 'Agarwal');
      expect(res.isValid).toBe(false);
      expect(res.error).toBe('First name is required.');
    });

    it('rejects a name over 30 characters', () => {
      const res = validateProfileName('Kislaya', 'a'.repeat(23));
      expect(res.isValid).toBe(false);
      expect(res.error).toBe('Use 30 characters or fewer.');
    });
  });
});
