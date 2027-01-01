'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X, MapPin, ChevronDown, ChevronUp, UserRound } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { Button } from '@/components/ui/Button';
import { BRAND } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { ThemeToggle } from './ThemeToggle';
import { motion, AnimatePresence } from 'framer-motion';
import { VoiceSearch } from '@/components/search/VoiceSearch';
import { useAuth } from '@/hooks/useAuth';

const links = [
  { href: '/', label: 'Home' },
  { href: '/services', label: 'Services' },
  { href: '/workers/find', label: 'Hire a Worker' },
  { href: '/how-it-works', label: 'How It Works' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];
const moreLinks = [{ href: '/provider/register', label: 'Become a Provider' }];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [location, setLocation] = useState(BRAND.defaultCity);
  const [locationDraft, setLocationDraft] = useState(BRAND.defaultCity);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const pathname = usePathname();
  const { user, isLoggedIn, isInitializing } = useAuth();
  const accountHref = user?.role === 'admin' || user?.role === 'superadmin' ? '/admin'
    : user?.role === 'provider' ? '/provider/dashboard'
    : user?.role === 'worker' ? '/worker'
    : user?.role === 'employer' ? '/employer' : '/dashboard';
  const displayName = user?.name?.trim() || 'My Account';
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U';
  const avatarUrl = user?.avatar?.trim();
  useEffect(() => setAvatarFailed(false), [avatarUrl]);
  useEffect(() => {
    try {
      const savedLocation = window.localStorage.getItem('servdeal.customer.location-label');
      if (savedLocation?.trim()) {
        setLocation(savedLocation);
        setLocationDraft(savedLocation);
      }
    } catch {
      // Location label remains available for this session if storage is unavailable.
    }
  }, []);
  const showAvatar = Boolean(avatarUrl) && !avatarFailed;

  const detectCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setLocationMessage('Is device/browser mein GPS location available nahi hai.');
      return;
    }
    setLocationLoading(true);
    setLocationMessage('Aapki GPS location detect ho rahi hai…');
    navigator.geolocation.getCurrentPosition(async (position) => {
      try {
        const { latitude, longitude } = position.coords;
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
          { headers: { Accept: 'application/json' } },
        );
        if (!response.ok) throw new Error('Address lookup failed');
        const result = await response.json();
        const address = result.address || {};
        const area = address.neighbourhood || address.suburb || address.city_district ||
          address.village || address.hamlet || address.town || address.city;
        const city = address.city || address.town || address.municipality ||
          address.county || address.state_district;
        const parts = [area, city, address.state].filter((part, index, all) =>
          Boolean(part) && all.indexOf(part) === index,
        );
        const detected = parts.slice(0, 2).join(', ') || result.name || result.display_name?.split(',').slice(0, 2).join(', ');
        if (!detected) throw new Error('Nearby area name not found');
        setLocation(detected);
        setLocationDraft(detected);
        setLocationMessage('Current GPS location update ho gayi.');
        try {
          window.localStorage.setItem('servdeal.customer.location-label', detected);
        } catch {
          // Keep the detected label in component state for this session.
        }
      } catch {
        setLocationMessage('GPS mil gaya, lekin area ka naam nahi mila. Dobara try karein.');
      } finally {
        setLocationLoading(false);
      }
    }, (error) => {
      setLocationLoading(false);
      setLocationMessage(
        error.code === error.PERMISSION_DENIED
          ? 'Location permission allow karein, phir dobara try karein.'
          : 'Current location nahi mil saki. GPS on karke dobara try karein.',
      );
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  };

  const saveManualLocation = () => {
    const nextLocation = locationDraft.trim();
    if (!nextLocation) return;
    setLocation(nextLocation);
    setLocationMessage('');
    try {
      window.localStorage.setItem('servdeal.customer.location-label', nextLocation);
    } catch {
      // Manual location remains active for this session.
    }
    setLocationOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0b1f4d] text-white shadow-[0_5px_24px_rgba(32,24,20,.16)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Logo className="[&_img]:h-9" />
          <button type="button" onClick={() => { setLocationDraft(location); setLocationOpen(true); }} className="sd-focus hidden max-w-52 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white sm:flex" aria-label="Change service location">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-200" /><span className="truncate">{location}</span><ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
        <nav className="hidden items-center gap-4 lg:flex">
          {links.map((link) => <Link key={link.href} href={link.href} className={cn('whitespace-nowrap text-sm transition hover:text-orange-200', pathname === link.href ? 'font-bold text-orange-200' : 'text-white/80')}>{link.label}</Link>)}
          <div className="relative">
            <button type="button" onClick={() => setMoreOpen(!moreOpen)} className="flex items-center gap-1 text-sm text-white/80 hover:text-orange-200">More {moreOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}</button>
            <AnimatePresence>{moreOpen && <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-4}} className="absolute right-0 top-full mt-3 w-52 rounded-2xl border border-stone-200 bg-white py-2 text-slate-900 shadow-xl">{moreLinks.map((link)=><Link key={link.href} href={link.href} onClick={()=>setMoreOpen(false)} className="block px-4 py-2.5 text-sm hover:bg-orange-50">{link.label}</Link>)}</motion.div>}</AnimatePresence>
          </div>
        </nav>
        <div className="hidden max-w-xs flex-1 lg:block"><VoiceSearch /></div>
        <div className="hidden shrink-0 items-center gap-2 lg:flex"><ThemeToggle />{isLoggedIn ? <Link href={accountHref} className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 py-1 pl-1 pr-3 transition hover:bg-white/15" aria-label="Open your account"><span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-orange-500 text-sm font-bold text-white">{showAvatar ? <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" onError={() => setAvatarFailed(true)} /> : initials}</span><span className="max-w-28 truncate text-left text-xs font-semibold text-white">{displayName}</span><ChevronDown className="h-3.5 w-3.5 text-white/70" /></Link> : !isInitializing ? <><Link href="/login"><Button variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white">Login</Button></Link><Link href="/signup"><Button size="sm" className="bg-orange-600 text-white hover:bg-orange-700">Create account</Button></Link></> : <span className="h-9 w-24 animate-pulse rounded-full bg-white/10" />}</div>
        <div className="flex items-center gap-2 lg:hidden">
          <Link href={isLoggedIn ? accountHref : '/login'} aria-label={isLoggedIn ? 'Open your account' : 'Login'} className="sd-focus flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-white/10 text-sm font-bold text-white">{isLoggedIn && showAvatar ? <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" onError={() => setAvatarFailed(true)} /> : isLoggedIn ? initials : <UserRound className="h-5 w-5" />}</Link>
          <button type="button" className="sd-focus rounded-full p-2 hover:bg-white/10" onClick={()=>setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'}>{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-3 sm:hidden">
        <button type="button" onClick={()=>{setLocationDraft(location);setLocationOpen(true);}} className="mb-2 inline-flex items-center gap-1.5 text-xs text-white/80"><MapPin className="h-3.5 w-3.5 text-orange-200" />{location}<ChevronDown className="h-3 w-3" /></button>
        <VoiceSearch />
      </div>
      <AnimatePresence>{open && <motion.div initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} className="border-t border-white/10 bg-[#17366f] lg:hidden"><div className="flex flex-col gap-1 p-4">{[...links,...moreLinks].map((link)=><Link key={link.href} href={link.href} onClick={()=>setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm text-white/90 hover:bg-white/10">{link.label}</Link>)}<div className="mt-2">{isLoggedIn ? <Link href={accountHref} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/10 p-3"><span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-orange-500 text-sm font-bold text-white">{showAvatar ? <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" onError={() => setAvatarFailed(true)} /> : initials}</span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{displayName}</span><span className="block text-xs capitalize text-white/65">{user?.role || 'Account'} · My account</span></span></Link> : !isInitializing ? <div className="flex gap-2"><Link href="/login" className="flex-1"><Button variant="outline" className="w-full border-white/30 bg-transparent text-white">Login</Button></Link><Link href="/signup" className="flex-1"><Button className="w-full bg-orange-600">Create account</Button></Link></div> : <div className="h-11 animate-pulse rounded-xl bg-white/10" />}</div></div></motion.div>}</AnimatePresence>
      <AnimatePresence>{locationOpen && <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={()=>setLocationOpen(false)}><motion.div initial={{y:12,opacity:0}} animate={{y:0,opacity:1}} exit={{y:12,opacity:0}} role="dialog" aria-modal="true" aria-labelledby="location-title" className="w-full max-w-sm rounded-3xl bg-white p-5 text-slate-900 shadow-2xl" onClick={(event)=>event.stopPropagation()}><div className="flex items-center justify-between"><h2 id="location-title" className="text-lg font-bold">Service location</h2><button type="button" onClick={()=>setLocationOpen(false)} aria-label="Close location dialog" className="rounded-full p-2 hover:bg-slate-100"><X className="h-5 w-5" /></button></div><button type="button" onClick={detectCurrentLocation} disabled={locationLoading} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-bold text-[#0b1f4d] disabled:opacity-60"><MapPin className="h-4 w-4 text-orange-600" />{locationLoading ? "Detecting current location…" : "Use my current GPS location"}</button>{locationMessage && <p role="status" className="mt-2 text-xs text-slate-600">{locationMessage}</p>}<label htmlFor="location-draft" className="mt-4 block text-sm font-medium">Or enter city / area manually</label><input id="location-draft" value={locationDraft} onChange={(event)=>setLocationDraft(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3 text-sm outline-none focus:border-orange-500" /><button type="button" onClick={saveManualLocation} className="mt-4 w-full rounded-xl bg-[#0b1f4d] px-4 py-3 text-sm font-bold text-white">Save location</button><p className="mt-2 text-xs text-slate-500">GPS se nearby area ka naam show hota hai. Aapki exact coordinates navbar par public nahi dikhayi jaati; booking mein selected service address alag use hota hai.</p></motion.div></motion.div>}</AnimatePresence>
    </header>
  );
}
