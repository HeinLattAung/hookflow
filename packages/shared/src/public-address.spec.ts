import { describe, expect, it } from 'vitest';
import { isPublicAddress, looksPublic } from './public-address.js';

describe('public addresses', () => {
  it.each([
    '127.0.0.1',
    '127.255.255.255',
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '198.18.0.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::127.0.0.1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    '2001:db8::1',
    '2001:0:7f00:1::',
    'fc00::1',
    'fd00:ec2::254',
    'fe80::1',
    'fe80::1%lo0',
    'ff02::1',
    'not an address',
    '',
  ])('refuses %s', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each([
    '1.1.1.1',
    '172.15.255.255',
    '172.32.0.1',
    '100.128.0.1',
    '169.253.0.1',
    '2606:4700:4700::1111',
    '2a00:1450:4001::1',
  ])('allows %s', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    'http://localhost',
    'http://LOCALHOST.:80',
    'http://app.localhost',
    'http://printer.local',
    'http://metadata.google.internal',
    'http://postgres:5432', // a Docker service name
    'http://127.1',
    'http://2130706433', // 127.0.0.1 as one number
    'http://0x7f.0.0.1',
    'http://[::1]',
    'http://[::ffff:10.0.0.1]',
  ])('refuses the URL %s', (url) => {
    expect(looksPublic(new URL(url))).toBe(false);
  });

  it('allows normal URLs', () => {
    for (const url of [
      'https://example.com/hook',
      'https://1.1.1.1',
      'https://[2606:4700:4700::1111]:8443/x',
    ]) {
      expect(looksPublic(new URL(url))).toBe(true);
    }
  });
});
