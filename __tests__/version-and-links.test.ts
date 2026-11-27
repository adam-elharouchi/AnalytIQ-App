import { rewriteIncomingPath } from '@/lib/links';
import { isBelowMinimum, parseVersion } from '@/lib/version';

describe('version comparison (mirrors the API)', () => {
  it.each([
    ['1.0.0', '1.0.1', true],
    ['1.9.0', '1.10.0', true], // numeric, not string, comparison
    ['1.4', '1.4.0', false], // padded: equal
    ['2.0.0', '1.9.9', false],
    ['1.2.3', '1.2.3', false],
  ])('%s below %s → %s', (current, minimum, expected) => {
    expect(isBelowMinimum(current, minimum)).toBe(expected);
  });

  it('never blocks on a version it cannot read', () => {
    expect(isBelowMinimum('1.0.0-beta', '2.0.0')).toBe(false);
    expect(isBelowMinimum('1.0.0', null)).toBe(false);
    expect(parseVersion('v1')).toBeNull();
  });
});

describe('incoming links', () => {
  it("routes the API's reset email to the app's screen, keeping the query", () => {
    expect(rewriteIncomingPath('/reset-password.html?token=abc&email=a%40b.co')).toBe(
      '/reset-password?token=abc&email=a%40b.co',
    );
  });

  it('leaves every other path alone', () => {
    expect(rewriteIncomingPath('/signin-link?token=abc')).toBe('/signin-link?token=abc');
    expect(rewriteIncomingPath('/reset-password.htmlx')).toBe('/reset-password.htmlx');
  });
});
