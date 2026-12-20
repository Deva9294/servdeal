'use client';

import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, string>) => void;
        };
      };
    };
  }
}

export function GoogleSignInButton({
  onCredential,
  onError,
}: {
  onCredential: (credential: string) => void;
  onError?: (message: string) => void;
}) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  const errorRef = useRef(onError);

  useEffect(() => {
    callbackRef.current = onCredential;
    errorRef.current = onError;
  }, [onCredential, onError]);

  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) {
      errorRef.current?.('Google sign-in is not configured. Please use email and password.');
      return;
    }

    let cancelled = false;
    const render = () => {
      if (cancelled || !buttonRef.current || !window.google) return;
      buttonRef.current.replaceChildren();
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response.credential) callbackRef.current(response.credential);
          else errorRef.current?.('Google did not return a sign-in credential.');
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        text: 'continue_with',
        width: String(Math.max(240, Math.floor(buttonRef.current.getBoundingClientRect().width))),
        logo_alignment: 'left',
      });
    };

    if (window.google) {
      render();
    } else {
      let script = document.querySelector<HTMLScriptElement>('script[data-servdeal-google="true"]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.dataset.servdealGoogle = 'true';
        document.head.appendChild(script);
      }
      script.addEventListener('load', render);
      script.addEventListener('error', () => errorRef.current?.('Google sign-in could not load. Please try email login.'));
      return () => {
        cancelled = true;
        script?.removeEventListener('load', render);
      };
    }
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="w-full">
      <div ref={buttonRef} className="flex min-h-11 w-full justify-center" />
      {!process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && (
        <p className="mt-1 text-center text-xs text-slate-500">Google sign-in will be available after deployment configuration.</p>
      )}
    </div>
  );
}
