import { configureStore, type Middleware } from '@reduxjs/toolkit';
import api from './api';
import inboxSlice from './features/inbox/inboxSlice';
import authSlice, { setHopenitySession } from './features/auth/authSlice';

/** Before a sign-in reaches any screen: a phone that still holds another person's messages puts them away first. */
const keepAccountsApart: Middleware = () => next => action => {
  if (setHopenitySession.match(action)) {
    // Loaded here because the log out code itself needs this store.
    (require('../services/accountChange') as typeof import('../services/accountChange')).beforeSignIn(action.payload.blob);
  }
  return next(action);
};

export const store = configureStore({
  reducer: {
    inbox: inboxSlice,
    auth: authSlice,
    api: api.reducer,
  },
  middleware: getDefaultMiddleware =>
    getDefaultMiddleware().concat(keepAccountsApart, api.middleware),
});

export type AppStore = typeof store;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
