export type BlogPost = {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  author: string;
  date: string;
  readTime: string;
  image: string;
  content: string[];
};

// Editorial fallback content used when the public blog API has no published articles.
export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'monsoon-home-maintenance-checklist',
    title: 'A Practical Monsoon Home Maintenance Checklist',
    excerpt: 'Simple checks for drains, damp areas, windows and electrical safety before heavy rain.',
    category: 'Home Care',
    author: 'ServDeal Editorial Team',
    date: '2026-05-10',
    readTime: '5 min',
    image: '🌧️',
    content: [
      'Heavy rain can expose small maintenance issues around a home. A short inspection before the season helps you identify work that may need attention.',
      'Clear leaves and debris from accessible balcony and terrace drains. Look for signs of water pooling, loose sealant around windows and damp patches on ceilings or walls. Do not climb onto unsafe roofs or ledges to inspect them.',
      'Keep electrical sockets, extension boards and appliances away from water. If wiring, a switchboard or an appliance becomes wet, do not touch it while powered. Switch off the relevant supply only if it is safe to do so and contact a qualified electrician.',
      'Check that doors and windows close properly and that stored items are not blocking ventilation. Arrange repairs early where possible rather than waiting for active leakage.',
      'If you book a professional, describe the issue clearly and confirm the scope, price and any material charges before work begins.',
    ],
  },
  {
    slug: 'how-to-choose-verified-electrician',
    title: 'Questions to Ask Before Hiring an Electrician',
    excerpt: 'A homeowner-friendly checklist for discussing electrical repairs and safety.',
    category: 'Safety',
    author: 'ServDeal Editorial Team',
    date: '2026-04-22',
    readTime: '5 min',
    image: '⚡',
    content: [
      'Electrical work can create serious risks when handled incorrectly. For repairs, installations or changes to a circuit, choose a suitably qualified professional and explain the symptoms before the visit.',
      'Ask what the inspection will cover, whether replacement parts are included and whether the professional will explain the proposed work before starting. Request an estimate for any additional work.',
      'Keep children and pets away from the work area. Do not attempt to repair exposed wiring, open a live distribution board or handle equipment that is sparking or overheating.',
      'After the job, ask for a brief explanation of what was repaired, any precautions to follow and documents or warranty information that apply to supplied parts.',
      'If you notice smoke, sparks or a burning smell, move away from the hazard and contact local emergency services or a qualified electrician as appropriate.',
    ],
  },
  {
    slug: 'deep-cleaning-vs-regular-cleaning',
    title: 'Deep Cleaning vs Regular Cleaning: How to Choose',
    excerpt: 'Understand the difference between routine upkeep and a more detailed home clean.',
    category: 'Cleaning',
    author: 'ServDeal Editorial Team',
    date: '2026-03-15',
    readTime: '4 min',
    image: '✨',
    content: [
      'Regular cleaning is intended to keep everyday dust and surface mess under control. It commonly focuses on floors, counters, bathrooms and frequently used spaces.',
      'Deep cleaning usually covers more detailed areas such as grout, corners, fixtures and places that are not part of a routine clean. The exact scope varies by provider and package.',
      'Before booking, check the room count, home size, included tasks and exclusions. Ask whether appliances, balconies, windows or upholstery are part of the quoted service or need separate add-ons.',
      'Mention delicate surfaces, pets or product sensitivities before the appointment. Keep valuables and personal items safely stored while the work is underway.',
      'A clear checklist agreed in advance helps both the customer and professional understand what completion means.',
    ],
  },
  {
    slug: 'ac-servicing-before-summer',
    title: 'What to Check Before Booking AC Servicing',
    excerpt: 'Prepare useful details about your air conditioner and understand common service items.',
    category: 'AC & Cooling',
    author: 'ServDeal Editorial Team',
    date: '2026-02-28',
    readTime: '5 min',
    image: '❄️',
    content: [
      'Before arranging AC servicing, note the unit type, approximate age and any symptoms such as weak cooling, unusual noise, water leakage or repeated shutdowns.',
      'Routine maintenance may include filter cleaning, checking drainage and inspecting accessible components. The exact work depends on the unit and the package selected.',
      'Refrigerant should not be added automatically as part of every service. Ask the technician to explain the diagnosis and any leak or repair findings before approving additional work.',
      'Confirm whether the quoted price includes indoor and outdoor unit cleaning, installation access, consumables and any extra charges. Make sure the outdoor unit can be reached safely.',
      'After service, ask what was checked and whether any follow-up repair is recommended. Keep the service record for future reference.',
    ],
  },
  {
    slug: 'earning-as-servdeal-provider',
    title: 'Build a Strong Profile as a Local Service Professional',
    excerpt: 'Practical ways to present your skills, communicate clearly and build customer confidence.',
    category: 'For Professionals',
    author: 'ServDeal Editorial Team',
    date: '2026-01-12',
    readTime: '4 min',
    image: '💼',
    content: [
      'A useful professional profile helps customers understand what work you offer and whether your skills match their request. Keep your name, service area, experience and contact information accurate.',
      'List only services you are equipped and qualified to perform. Describe the work clearly and keep your service prices, labour charges and travel charges up to date.',
      'Respond to booking requests promptly when you are available. If you cannot take a job, update your availability so customers are not left waiting for an answer.',
      'Explain the scope and any additional material costs before beginning work. Communicate delays early and treat customer property with care.',
      'Do not promise a particular number of jobs, earnings or ratings. Consistent communication and reliable work are the foundation of a professional reputation.',
    ],
  },
  {
    slug: 'safe-pest-control-with-kids-pets',
    title: 'Preparing Your Home for a Pest-Control Visit',
    excerpt: 'What to discuss with a professional before treatment in a home with children or pets.',
    category: 'Home Safety',
    author: 'ServDeal Editorial Team',
    date: '2025-12-05',
    readTime: '4 min',
    image: '🛡️',
    content: [
      'Before a pest-control visit, describe the pest problem, where it appears and whether children, pets, aquariums or food-preparation areas are present.',
      'Ask the professional which treatment is proposed, what preparation is required and how long people and pets should stay away from treated areas. Follow the product label and the professional instructions.',
      'Store food, utensils and pet supplies as advised. Do not mix cleaning chemicals or apply additional pesticides unless the product instructions specifically allow it.',
      'Request written information about the treatment, ventilation, cleaning restrictions and any follow-up visit that is included in the agreed scope.',
      'If anyone experiences a suspected reaction after treatment, move away from the exposure and seek appropriate medical or veterinary advice.',
    ],
  },
];

export const getBlogBySlug = (slug: string) => BLOG_POSTS.find((post) => post.slug === slug);
