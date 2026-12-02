import { CryptoReferenceGenerator } from './reference-generator';

describe('CryptoReferenceGenerator', () => {
  const generator = new CryptoReferenceGenerator();

  it('produces TX- plus 8 readable characters (no 0, O, 1 or I)', () => {
    for (let i = 0; i < 200; i++) {
      expect(generator.next()).toMatch(/^TX-[2-9A-HJ-NP-Z]{8}$/);
    }
  });

  it('does not repeat across many generations', () => {
    const references = new Set(
      Array.from({ length: 5_000 }, () => generator.next()),
    );

    expect(references.size).toBe(5_000);
  });
});
