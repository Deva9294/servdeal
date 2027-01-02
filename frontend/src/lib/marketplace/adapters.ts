/**
 * UI-only adapters for the public service marketplace.
 * Keep backend payloads and API contracts unchanged; normalize at the view boundary.
 */
export type MarketplaceService = {
  id: string;
  name: string;
  slug: string;
  icon?: string;
  image?: string;
  description?: string;
  category?: string;
  categorySlug?: string;
  startingPrice?: number;
  rating?: number;
  reviewCount?: number;
  duration?: string;
};

type UnknownRecord = Record<string, unknown>;
const asRecord = (value: unknown): UnknownRecord =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as UnknownRecord : {};
const firstText = (...values: unknown[]): string | undefined => {
  for (const value of values) if (typeof value === 'string' && value.trim()) return value.trim();
  return undefined;
};
const finiteNumber = (...values: unknown[]): number | undefined => {
  for (const value of values) {
    const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return undefined;
};
export function toMarketplaceService(input: unknown): MarketplaceService | null {
  const item = asRecord(input);
  const name = firstText(item.name, item.title, item.serviceName);
  const slug = firstText(item.slug, item.serviceSlug);
  if (!name || !slug) return null;
  const category = asRecord(item.category);
  const id = firstText(item._id, item.id) || slug;
  const image = firstText(item.image, item.imageUrl, item.coverImage);
  const description = firstText(item.shortDescription, item.description);
  const icon = firstText(item.icon, item.iconName);
  const duration = firstText(item.duration, item.estimatedDuration);
  const categoryName = firstText(category.name, item.categoryName);
  const categorySlug = firstText(category.slug, item.categorySlug);
  return {
    id, name, slug,
    ...(icon ? { icon } : {}),
    ...(image ? { image } : {}),
    ...(description ? { description } : {}),
    ...(categoryName ? { category: categoryName } : {}),
    ...(categorySlug ? { categorySlug } : {}),
    ...(finiteNumber(item.basePrice, item.startingPrice, item.price) !== undefined ? { startingPrice: finiteNumber(item.basePrice, item.startingPrice, item.price) } : {}),
    ...(finiteNumber(item.rating, item.averageRating) !== undefined ? { rating: finiteNumber(item.rating, item.averageRating) } : {}),
    ...(finiteNumber(item.reviewCount, item.totalReviews) !== undefined ? { reviewCount: finiteNumber(item.reviewCount, item.totalReviews) } : {}),
    ...(duration ? { duration } : {}),
  };
}
export function toMarketplaceServices(input: unknown): MarketplaceService[] {
  if (!Array.isArray(input)) return [];
  return input.map(toMarketplaceService).filter((item): item is MarketplaceService => item !== null);
}
