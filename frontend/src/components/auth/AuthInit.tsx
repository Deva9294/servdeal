'use client';

import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import api from '@/lib/api';
import { setCredentials, logout, finishInitializing } from '@/store/authSlice';

function readStoredToken() {
  const cookieParts = document.cookie.split('; ');
  const cookie = cookieParts.find((part) => part.startsWith('token='));
  return cookie ? decodeURIComponent(cookie.slice('token='.length)) : localStorage.getItem('token');
}

export function AuthInit() {
  const dispatch = useDispatch();

  useEffect(() => {
    let active = true;
    const token = readStoredToken();
    if (!token) {
      dispatch(finishInitializing());
      return () => { active = false; };
    }

    api.get('/auth/me')
      .then(({ data }) => {
        // A login may have replaced the token while this startup request was in flight.
        // Never let an older response overwrite the newer authenticated session.
        if (!active || readStoredToken() !== token) return;
        if (!data?.user) throw new Error('Session response did not include a user');
        dispatch(setCredentials({ user: data.user, token }));
      })
      .catch((err) => {
        if (!active || readStoredToken() !== token) return;
        const status = (err as { response?: { status?: number } }).response?.status;
        if (status === 401) dispatch(logout());
        else dispatch(finishInitializing());
      });

    return () => { active = false; };
  }, [dispatch]);

  return null;
}
