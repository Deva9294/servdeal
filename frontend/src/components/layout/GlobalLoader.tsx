'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export default function GlobalLoader() {
  const pathname = usePathname();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(false);
  }, [pathname]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a');
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname || anchor.getAttribute('href')?.startsWith('#')) return;
      setLoading(true);
    };

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, []);

  if (!loading) return null;

  return (
    <div className="servdeal-route-loader" role="status" aria-live="polite" aria-label="Loading page">
      <div className="servdeal-loader-panel">
        <div className="servdeal-loader-mark">
          <span className="servdeal-loader-orbit" />
          <span className="servdeal-loader-core">SD</span>
          <span className="servdeal-loader-spark">✦</span>
        </div>
        <div className="servdeal-loader-name">Serv<span>Deal</span></div>
        <div className="servdeal-loader-track"><span /></div>
        <p>Fixing Problems, Delivering Trust</p>
      </div>
    </div>
  );
}
