import { z } from "zod";

export const UserRoleSchema = z.enum(["customer", "provider", "worker", "employer", "employee", "admin", "superadmin"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const AuthUserSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  email: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  role: UserRoleSchema,
  avatar: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const AuthTokensSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresIn: z.number().positive().optional(),
});
export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const ApiEnvelopeSchema = <T extends z.ZodTypeAny>(data: T) => z.object({
  success: z.boolean(),
  data: data.optional(),
  message: z.string().optional(),
});
export const ApiErrorSchema = z.object({
  success: z.literal(false).optional(),
  message: z.string(),
  code: z.string().optional(),
  details: z.unknown().optional(),
  requestId: z.string().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const PaginationSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative().optional(),
  totalPages: z.number().int().nonnegative().optional(),
  hasNextPage: z.boolean().optional(),
  nextCursor: z.string().nullable().optional(),
});
export type Pagination = z.infer<typeof PaginationSchema>;

export const PaginatedResponseSchema = <T extends z.ZodTypeAny>(item: T) => z.object({
  success: z.boolean(),
  data: z.array(item),
  pagination: PaginationSchema.optional(),
});
export type PaginatedResponse<T> = { success: boolean; data: T[]; pagination?: Pagination };

export const BookingStatusSchema = z.enum([
  "pending", "upcoming", "on_the_way", "arrived", "in_progress", "completed", "paid", "cancelled",
]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const MoneySchema = z.object({
  amount: z.number().nonnegative(),
  currency: z.literal("INR").default("INR"),
});
export type Money = z.infer<typeof MoneySchema>;

// Quotes are server-authored. Clients display these values and must not recompute
// commission, GST, wallet splits, travel charges or payable totals.
export const ProviderQuoteSchema = z.object({
  serviceFee: z.number().nonnegative(),
  labourCharge: z.number().nonnegative(),
  travelDistanceKm: z.number().nonnegative().optional(),
  travelCharge: z.number().nonnegative().optional(),
  estimatedTotal: z.number().nonnegative(),
  currency: z.literal("INR").default("INR"),
});
export type ProviderQuote = z.infer<typeof ProviderQuoteSchema>;

export const BookingSummarySchema = z.object({
  id: z.string(),
  bookingId: z.string().optional(),
  status: BookingStatusSchema,
  serviceId: z.string(),
  providerId: z.string().nullable().optional(),
  scheduledAt: z.string(),
  paymentStatus: z.enum(["pending", "paid", "failed", "refunded"]).optional(),
  quote: ProviderQuoteSchema.optional(),
});
export type BookingSummary = z.infer<typeof BookingSummarySchema>;

export const DeviceRegistrationSchema = z.object({
  token: z.string().min(16),
  platform: z.enum(["android", "ios"]),
  appRole: z.enum(["customer", "provider", "worker"]),
  deviceId: z.string().optional(),
});
export type DeviceRegistration = z.infer<typeof DeviceRegistrationSchema>;
