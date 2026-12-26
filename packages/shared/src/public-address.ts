import { BlockList, isIP } from 'node:net';

// Every range that is not a public unicast address (IANA special-purpose
// registries): this computer, private networks, cloud metadata, multicast.
const blockedIpv4 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blockedIpv4.addSubnet(network, prefix, 'ipv4');
}

// The public part of IPv6. Everything outside it is refused, including forms
// that hide an IPv4 address (::ffff:127.0.0.1 and 64:ff9b::7f00:1).
const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');
const blockedIpv6 = new BlockList();
for (const [network, prefix] of [
  ['2001::', 23], // protocol assignments, including Teredo tunnels
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4, which contains an IPv4 address
  ['3fff::', 20], // documentation
] as const) {
  blockedIpv6.addSubnet(network, prefix, 'ipv6');
}

export function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !blockedIpv4.check(address, 'ipv4');
    case 6:
      return (
        globalIpv6.check(address, 'ipv6') && !blockedIpv6.check(address, 'ipv6')
      );
    default:
      return false;
  }
}

/** The host of a URL as an IP address, or null if it is a name. */
export function literalAddress(url: URL): string | null {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  return isIP(host) ? host : null;
}

/**
 * Refuses URLs that are private at first sight. A public name can still resolve
 * to a private address, so the worker checks again when it connects.
 */
export function looksPublic(url: URL): boolean {
  const address = literalAddress(url);
  if (address) return isPublicAddress(address);
  const name = url.hostname.toLowerCase().replace(/\.$/, '');
  return (
    name.includes('.') && !/\.(localhost|local|internal|home\.arpa)$/.test(name)
  );
}
