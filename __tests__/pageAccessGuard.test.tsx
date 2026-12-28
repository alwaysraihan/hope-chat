import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

let mockState: any;
const mockDispatch = jest.fn();
jest.mock('../src/hooks/redux', () => ({ useAppDispatch: () => mockDispatch, useAppSelector: (f: any) => f(mockState) }));
jest.mock('../src/redux/features/auth/authSlice', () => ({
  selectAuthToken: (s: any) => s.auth.token,
  selectActivePage: (s: any) => s.auth.activePage,
  setActivePage: (page: any) => ({ type: 'setActivePage', page }),
}));
import { usePageAccessGuard } from '../src/hooks/usePageAccessGuard';

const Guard = () => { usePageAccessGuard(); return null; };
let tree: ReactTestRenderer;
const answer = (ok: boolean, responseObject: unknown) => { (globalThis as any).fetch = jest.fn(async () => ({ ok, json: async () => ({ responseObject }) })); };
const openAs = async (id: string) => {
  mockState = { auth: { token: 't', activePage: { id, name: 'P', image: null } } };
  await act(async () => { tree = create(<Guard />); });
};
beforeEach(() => mockDispatch.mockClear());
afterEach(() => act(() => tree.unmount()));

it("leaves a page this account does not run", async () => {
  answer(true, [{ id: 71, page_id: 'p71' }]);
  await openAs('70');
  expect(mockDispatch.mock.calls).toEqual([[{ type: 'setActivePage', page: null }]]);
});

it('leaves when the account runs no page at all', async () => {
  answer(true, []);
  await openAs('70');
  expect(mockDispatch).toHaveBeenCalledTimes(1);
});

it('stays on my own page, by either id', async () => {
  answer(true, [{ id: 71, page_id: 'p71' }]);
  await openAs('71');
  act(() => tree.unmount());
  await openAs('p71');
  expect(mockDispatch).not.toHaveBeenCalled();
});

it('changes nothing when the server cannot say', async () => {
  answer(false, null);
  await openAs('71');
  expect(mockDispatch).not.toHaveBeenCalled();
});
