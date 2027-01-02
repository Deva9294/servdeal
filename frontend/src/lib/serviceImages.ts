const image = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=640&q=82`;

const pools: Record<string, string[]> = {
  electrical: ['photo-1621905251189-236bf8be1a1a','photo-1621905251918-48416bd8575a','photo-1581092921461-eab62e97a780'],
  appliance: ['photo-1581092160562-40aa08e78837','photo-1585771724684-38269d6639fd','photo-1558618666-fcd25c85cd64'],
  plumbing: ['photo-1607472586893-edb57bdc0e39','photo-1600566753086-00f18fb6b3ea','photo-1620626011761-996317b8d101'],
  cleaning: ['photo-1581578731548-c64695cc6952','photo-1527515637462-cff94eecc1ac','photo-1563453392212-326f5e854473'],
  construction: ['photo-1504307651254-35680f356dfd','photo-1503387762-592deb58ef4e','photo-1504917595217-d4dc5ebe6122'],
  paint: ['photo-1562259949-e8e7689d7828','photo-1589939705384-5185137a7f0f'],
  vehicle: ['photo-1486262715619-67b85e0b08d3','photo-1503376780353-7e6692767b70','photo-1492144534655-ae79c964c9d7'],
  beauty: ['photo-1560066984-138dadb4c035','photo-1522337360788-8b13dee7a37e'],
  healthcare: ['photo-1576091160399-112ba8d25d1d','photo-1584515933487-779824d29309'],
  education: ['photo-1509062522246-3755977927d7','photo-1503676260728-1c00da094a0b'],
  digital: ['photo-1498050108023-c5249f4df085','photo-1519389950473-47ba0277781c'],
  agriculture: ['photo-1500382017468-9049fed747ef','photo-1500937386664-56d1dfef3854'],
  security: ['photo-1557597774-9d273605dfa9','photo-1582139329536-e7284fece509'],
  events: ['photo-1511795409834-ef04bbd61622','photo-1519167758481-83f550bb49b3'],
  home: ['photo-1600210492486-724fe5c67fb0','photo-1600566753190-17f0baa2a6c3'],
  generic: ['photo-1581578731548-c64695cc6952','photo-1521737711867-e3b97375f902'],
};

export function getServiceImage(service: { name?: string; slug?: string; category?: string; icon?: string; image?: string }) {
  if (service.image?.trim()) return service.image;
  const key = `${service.slug || ''} ${service.name || ''} ${service.category || ''} ${service.icon || ''}`.toLowerCase();
  let pool = pools.generic;
  if (/farm|agri|tractor|harvest|crop|kheti|garden|irrigation/.test(key)) pool = pools.agriculture;
  else if (/electric|wiring|fan|inverter|battery|solar|smart-home|network|cctv|zap|plug/.test(key)) pool = pools.electrical;
  else if (/plumb|pipe|bathroom|waterproof|tank|ro-|purifier|geyser|droplet/.test(key)) pool = pools.plumbing;
  else if (/clean|maid|cook|pest|sofa|laundry|sanit|mattress|termite|sparkles/.test(key)) pool = pools.cleaning;
  else if (/paint/.test(key)) pool = pools.paint;
  else if (/car|bike|vehicle|towing|puncture|oil-change|driver|tyre/.test(key)) pool = pools.vehicle;
  else if (/beauty|salon|hair|makeup|mehndi|spa|massage|nail|yoga|fitness/.test(key)) pool = pools.beauty;
  else if (/nurs|doctor|medical|physio|lab-test|elder|baby|care/.test(key)) pool = pools.healthcare;
  else if (/tutor|teacher|education|music|dance|art-class|language/.test(key)) pool = pools.education;
  else if (/website|digital|marketing|computer|laptop|mobile|printer|software|content|gst|legal|account|business/.test(key)) pool = pools.digital;
  else if (/security|guard|locksmith|fire-safety/.test(key)) pool = pools.security;
  else if (/event|wedding|catering|photography/.test(key)) pool = pools.events;
  else if (/construction|mason|building|weld|demolition|excavat|concrete|steel|tile|ceiling|renovat|architect|carpent|furniture|modular|hammer|hardhat/.test(key)) pool = pools.construction;
  else if (/appliance|ac-|washing|refrigerator|microwave|dishwasher|chimney|repair|snowflake|washingmachine/.test(key)) pool = pools.appliance;
  else if (/home|interior|glass|door|kitchen/.test(key)) pool = pools.home;
  let hash = 0;
  for (const char of (service.slug || service.name || 'servdeal')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return image(pool[hash % pool.length]);
}
