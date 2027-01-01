import { expect, it } from 'vitest';
import { signsOf } from './signs';

const signs = (...urls: string[]) => [
  ...signsOf(urls.map((url, index) => ({ id: String(index), url }))).values(),
];

it.each([
  ['https://night-shop.example/webhooks', 'Night Shop'],
  ['https://www.warehouse.example', 'Warehouse'],
  ['https://api.hooks.corner_bakery.co.uk/v1', 'Corner Bakery'],
  ['https://api.example/hooks', 'Api'],
  ['https://api.hooks/', 'Api'],
  ['http://receiver:8080/hooks', 'Receiver'],
  ['http://localhost:4000/orders', 'Orders'],
  ['http://localhost:4000/hooks', 'Port 4000'],
  ['https://203.0.113.7/', '203.0.113.7'],
  ['http://[::1]:4000/', 'Port 4000'],
  ['https://a-very-long-name-of-a-shop.example', 'A Very Long N…'],
  ['https://example.com/%E0%A4%A', 'Example'],
  ['not an address', 'not an address'],
])('%s has the sign %s', (url, sign) => {
  expect(signs(url)).toEqual([sign]);
});

it('tells two on one server apart by the end of their path', () => {
  expect(
    signs(
      'https://shop.example/webhooks/warehouse',
      'https://shop.example/webhooks/e-mail',
      'https://other.example/webhooks/warehouse',
    ),
  ).toEqual(['Warehouse', 'E Mail', 'Other']);
});

it('keeps the name of the server where the path does not help', () => {
  expect(
    signs(
      'https://shop.example/hooks',
      'https://api.shop.example/v2',
      'https://shop.example/%E0%A4%A',
      'https://shop.example/%E1%80%86',
    ),
  ).toEqual(['Shop', 'Shop', '%E0%A4%A', 'ဆ']);
});
