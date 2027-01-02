'use client';

import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import type { MarketplaceService } from '@/lib/marketplace/adapters';

export function ServiceShelf({ title, subtitle, services, loading = false, emptyText = 'No active services are available here yet.', compact = false, showAdminPrice = false }: {
  title: string;
  subtitle?: string;
  services: MarketplaceService[];
  loading?: boolean;
  emptyText?: string;
  compact?: boolean;
  showAdminPrice?: boolean;
}) {
  const photo = (id: string) => 'https://images.unsplash.com/' + id + '?auto=format&fit=crop&w=900&q=82';
  const pools: Record<string, string[]> = {
    electrical: ['photo-1621905251189-236bf8be1a1a','photo-1621905251918-48416bd8575a','photo-1581092921461-eab62e97a780','photo-1518770660439-4636190af475'],
    appliance: ['photo-1581092160562-40aa08e78837','photo-1585771724684-38269d6639fd','photo-1558618666-fcd25c85cd64','photo-1581147036324-c17ac41f4f9a'],
    plumbing: ['photo-1607472586893-edb57bdc0e39','photo-1600566753086-00f18fb6b3ea','photo-1620626011761-996317b8d101'],
    cleaning: ['photo-1581578731548-c64695cc6952','photo-1527515637462-cff94eecc1ac','photo-1556911220-e15b29be8c8f','photo-1563453392212-326f5e854473'],
    construction: ['photo-1504307651254-35680f356dfd','photo-1503387762-592deb58ef4e','photo-1504917595217-d4dc5ebe6122','photo-1517581177682-a085bb7ffb15'],
    paint: ['photo-1562259949-e8e7689d7828','photo-1589939705384-5185137a7f0f','photo-1560435650-7470a4d8d7f7'],
    vehicle: ['photo-1486262715619-67b85e0b08d3','photo-1503376780353-7e6692767b70','photo-1492144534655-ae79c964c9d7','photo-1552519507-da3b142c6e3d'],
    beauty: ['photo-1560066984-138dadb4c035','photo-1522337360788-8b13dee7a37e','photo-1487412720507-e7ab37603c6f'],
    healthcare: ['photo-1576091160399-112ba8d25d1d','photo-1584515933487-779824d29309','photo-1579684385127-1ef15d508118'],
    education: ['photo-1509062522246-3755977927d7','photo-1503676260728-1c00da094a0b','photo-1524178232363-1fb2b075b655'],
    digital: ['photo-1498050108023-c5249f4df085','photo-1519389950473-47ba0277781c','photo-1460925895917-afdab827c52f'],
    agriculture: ['photo-1500382017468-9049fed747ef','photo-1500937386664-56d1dfef3854','photo-1499529112087-3cb3b73a0e1a'],
    security: ['photo-1557597774-9d273605dfa9','photo-1582139329536-e7284fece509'],
    events: ['photo-1511795409834-ef04bbd61622','photo-1519167758481-83f550bb49b3'],
    home: ['photo-1600210492486-724fe5c67fb0','photo-1600566753190-17f0baa2a6c3','photo-1600585154340-be6161a56a0c'],
    generic: ['photo-1581578731548-c64695cc6952','photo-1521737711867-e3b97375f902','photo-1521791136064-7986c2920216'],
  };
  const poolFor = (service: MarketplaceService) => {
    const key = (service.slug + ' ' + service.name + ' ' + (service.category || '')).toLowerCase();
    if (/farm|agri|tractor|harvest|crop|kheti|garden|borewell|irrigation/.test(key)) return pools.agriculture;
    if (/electric|wiring|fan-repair|inverter|battery|solar|smart-home|network|cctv/.test(key)) return pools.electrical;
    if (/plumb|pipe|bathroom|waterproof|tank|ro-|purifier|geyser/.test(key)) return pools.plumbing;
    if (/clean|maid|cook|pest|sofa|laundry|sanit|mattress|termite|house.?help/.test(key)) return pools.cleaning;
    if (/paint/.test(key)) return pools.paint;
    if (/car|bike|vehicle|towing|puncture|oil-change|driver|tyre/.test(key)) return pools.vehicle;
    if (/beauty|salon|hair|makeup|mehndi|spa|massage|nail|yoga|fitness/.test(key)) return pools.beauty;
    if (/nurs|doctor|medical|physio|lab-test|elder|baby|care/.test(key)) return pools.healthcare;
    if (/tutor|teacher|education|music|dance|art-class|language/.test(key)) return pools.education;
    if (/website|digital|marketing|computer|laptop|mobile|printer|software|content|gst|legal|account|pan-card|business-registration/.test(key)) return pools.digital;
    if (/security|guard|locksmith|fire-safety/.test(key)) return pools.security;
    if (/event|wedding|catering|photography/.test(key)) return pools.events;
    if (/construction|mason|building|weld|demolition|excavat|concrete|steel|tile|ceiling|renovat|architect|carpent|furniture|modular/.test(key)) return pools.construction;
    if (/appliance|ac-|washing|refrigerator|microwave|dishwasher|chimney|repair/.test(key)) return pools.appliance;
    if (/home|interior|glass|door|kitchen/.test(key)) return pools.home;
    return pools.generic;
  };
  const usedImages = new Set<string>();
  const imageFor = (service: MarketplaceService) => {
    const candidates = poolFor(service);
    const preferred = service.image || undefined;
    if (preferred) { usedImages.add(preferred); return preferred; }
    let hash = 0;
    for (const char of service.slug) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    const start = hash % candidates.length;
    const selected = candidates.map((_, offset) => candidates[(start + offset) % candidates.length]).find((id) => !usedImages.has(id));
    const chosen = selected || pools.generic.find((id) => !usedImages.has(id)) || pools.generic[start % pools.generic.length];
    usedImages.add(chosen);
    return photo(chosen);
  };
  return (
    <section className={compact ? 'pt-6' : 'py-8 sm:py-10'}>
      <div className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#0b1f4d] sm:text-2xl">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
          <Link href="/services" className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-orange-700 hover:text-orange-800">View all <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: compact ? 4 : 8 }).map((_, index) => <div key={index} className="h-40 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />)}</div>
        ) : services.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {services.map((service) => (
              <Link key={service.id} href={`/services/${service.slug}`} className="group min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_5px_18px_rgba(11,31,77,.045)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(11,31,77,.12)]">
                <div className={compact ? 'relative h-28 overflow-hidden sm:h-36' : 'relative h-36 overflow-hidden sm:h-44'}>
                  <img src={imageFor(service)} alt={service.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/65 to-transparent" />
                  <span className="absolute bottom-2 left-3 right-3 line-clamp-1 text-sm font-bold text-white drop-shadow">{service.name}</span>
                  <span className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-orange-700 shadow-sm"><ServiceIcon name={service.icon || 'Sparkles'} className="!h-8 !w-8 bg-transparent" iconClassName="h-4 w-4" /></span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0"><span className="block truncate text-xs font-medium text-slate-500">{service.category || 'Home service'}</span>{showAdminPrice && typeof service.startingPrice === 'number' && service.startingPrice > 0 && <span className="mt-1 block text-xs font-extrabold text-[#0b1f4d]">Starting at ₹{service.startingPrice.toLocaleString('en-IN')}</span>}</div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-700 transition group-hover:bg-orange-600 group-hover:text-white"><ArrowUpRight className="h-4 w-4" /></span>
                </div>
              </Link>
            ))}
          </div>
        ) : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">{emptyText}</p>}
      </div>
    </section>
  );
}
