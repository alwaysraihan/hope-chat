import { confirmPushDelivered } from '../src/services/deliveryAck';

jest.mock('../src/config/env', () => ({ API_BASE_URL: 'https://api.test/' }));

const post = jest.fn();
beforeEach(() => { post.mockReset().mockResolvedValue({ ok: true }); (globalThis as { fetch: unknown }).fetch = post; });

it('sends back only the ticket the push carried', async () => {
  await confirmPushDelivered({ type: 'MESSAGE', body: 'secret', delivery_ticket: 'v1.7.9.2.sig' });
  expect(post).toHaveBeenCalledWith('https://api.test/api/v2/chats/delivered', expect.objectContaining({ method: 'POST', body: '{"ticket":"v1.7.9.2.sig"}' }));
});

it('is quiet without a ticket or a connection', async () => {
  await confirmPushDelivered({ type: 'FRIEND_REQUEST' });
  expect(post).not.toHaveBeenCalled();
  post.mockRejectedValue(new Error('offline'));
  await expect(confirmPushDelivered({ delivery_ticket: 't' })).resolves.toBeUndefined();
});
