package com.servdeal.app

import okhttp3.Interceptor
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.RequestBody
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*

data class ApiResponse<T>(
    val success: Boolean = false,
    val data: T? = null,
    val token: String? = null,
    val refreshToken: String? = null,
    val user: UserDto? = null,
    val message: String? = null,
    val requiresPayment: Boolean = false,
    val advanceAmount: Double? = null,
    val payu: PayuDto? = null,
    val count: Int? = null,
    val paymentId: String? = null,
    val amount: Double? = null,
    val jobs: List<JobPostDto>? = null,
    val applications: List<JobPostDto>? = null,
    val worker: WorkerProfileDto? = null,
    val employer: EmployerProfileDto? = null,
    val skills: List<SkillDto>? = null
)
data class MobileCheckoutTicket(val checkoutUrl: String? = null, val expiresInSeconds: Int? = null)
data class ChatMessageDto(
    val _id: String? = null,
    val sender: UserDto? = null,
    val text: String? = null,
    val createdAt: String? = null
)
data class ChatDto(
    val _id: String? = null,
    val booking: String? = null,
    val participants: List<UserDto>? = null,
    val messages: List<ChatMessageDto>? = null,
    val lastMessageAt: String? = null
)
data class RefundBookingDto(val bookingId: String? = null, val amount: Double? = null, val service: String? = null, val status: String? = null)
data class RefundDto(
    val _id: String? = null,
    val amount: Double = 0.0,
    val reason: String? = null,
    val status: String? = null,
    val refundMethod: String? = null,
    val notes: String? = null,
    val createdAt: String? = null,
    val booking: RefundBookingDto? = null,
    val user: UserDto? = null
)
data class ReviewDto(
    val _id: String? = null,
    val rating: Int = 0,
    val comment: String? = null,
    val createdAt: String? = null,
    val customer: UserDto? = null
)
data class SavedAddress(
    val _id: String? = null,
    val label: String? = null,
    val line1: String? = null,
    val line2: String? = null,
    val city: String? = null,
    val state: String? = null,
    val pincode: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val isDefault: Boolean = false
)
data class NotificationItem(
    val _id: String? = null,
    val title: String? = null,
    val message: String? = null,
    val type: String? = null,
    val isRead: Boolean = false,
    val createdAt: String? = null
)
data class WalletDto(
    val balance: Double = 0.0,
    val pendingBalance: Double = 0.0,
    val totalCredited: Double = 0.0,
    val totalDebited: Double = 0.0
)
data class WalletTxnDto(
    val _id: String? = null,
    val transactionId: String? = null,
    val amount: Double = 0.0,
    val type: String? = null,
    val status: String? = null,
    val description: String? = null,
    val createdAt: String? = null
)
data class SkillDto(val _id: String? = null, val name: String? = null, val slug: String? = null, val category: String? = null)
data class JobPostDto(
    val _id: String? = null,
    val title: String? = null,
    val description: String? = null,
    val workType: String? = null,
    val paymentType: String? = null,
    val budgetMin: Double? = null,
    val budgetMax: Double? = null,
    val workerCount: Int? = null,
    val city: String? = null,
    val status: String? = null,
    val applicants: List<Any>? = null,
    val employer: EmployerProfileDto? = null
)
data class WorkerProfileDto(
    val _id: String? = null,
    val skills: List<SkillDto>? = null,
    val experienceYears: Int? = null,
    val expectedDailyWage: Double? = null,
    val expectedMonthlySalary: Double? = null,
    val availabilityType: String? = null,
    val availableForWork: Boolean = false,
    val workingRadiusKm: Int? = null,
    val verificationStatus: String? = null
)
data class EmployerProfileDto(
    val _id: String? = null,
    val companyName: String? = null,
    val employerType: String? = null,
    val verificationStatus: String? = null
)
data class ProviderPayoutDto(
    val _id: String? = null,
    val payoutId: String? = null,
    val amount: Double = 0.0,
    val status: String? = null,
    val payoutMethod: String? = null,
    val requestedAt: String? = null,
    val payoutReference: String? = null,
    val rejectionReason: String? = null,
    val user: UserDto? = null,
    val provider: ProviderItem? = null,
    val destination: Map<String, String>? = null
)
data class MyPayoutsDto(
    val payouts: List<ProviderPayoutDto> = emptyList(),
    val wallet: WalletDto? = null
)
data class AdminDashboardDto(
    val totalUsers: Int = 0,
    val totalProviders: Int = 0,
    val totalBookings: Int = 0,
    val totalEarnings: Double = 0.0,
    val monthlyRevenue: Double = 0.0,
    val pendingBookings: Int = 0,
    val pendingVerifications: Int = 0,
    val completed: Int = 0,
    val cancelled: Int = 0,
    val failedPaymentsToday: Int = 0
)
data class PayuDto(val action: String? = null, val udf3: String? = null)
data class UserDto(val id: String? = null, val _id: String? = null, val name: String? = null, val email: String? = null, val phone: String? = null, val role: String? = null, val city: String? = null, val state: String? = null, val preferredLanguage: String? = null, val notificationsEnabled: Boolean? = null)
data class ServiceItem(val _id: String? = null, val name: String? = null, val slug: String? = null, val icon: String? = null, val description: String? = null, val shortDescription: String? = null, val basePrice: Double? = null)
data class ProviderItem(
    val _id: String? = null,
    val fullName: String? = null,
    val shopName: String? = null,
    val categories: List<String>? = null,
    val profilePicture: String? = null,
    val distance: Double? = null,
    val rating: Double? = null,
    val reviewCount: Int? = null,
    val completedJobs: Int? = null,
    val labourCharge: Double? = null,
    val travelRatePerKm: Double? = null,
    val serviceRadiusKm: Double? = null,
    val isOnline: Boolean = false,
    val verificationStatus: String? = null,
    val pricingQuote: ProviderPriceQuote? = null,
    val user: UserDto? = null
)
data class ProviderPriceQuote(
    val serviceFee: Double = 0.0,
    val labourCharge: Double = 0.0,
    val travelRatePerKm: Double = 0.0,
    val travelDistanceKm: Double = 0.0,
    val travelCharge: Double = 0.0,
    val estimatedTotal: Double = 0.0
)
data class BookingItem(
    val _id: String? = null,
    val bookingId: String? = null,
    val status: String? = null,
    val category: String? = null,
    val service: ServiceItem? = null,
    val customer: UserDto? = null,
    val scheduledAt: String? = null,
    val timeSlot: String? = null,
    val estimatedAmount: Double? = null,
    val advanceAmount: Double? = null,
    val paymentStatus: String? = null,
    val workPhotos: List<String>? = null,
    val customerRating: Int? = null,
    val customerReview: String? = null,
    val paymentMethod: String? = null,
    val finalPaymentStatus: String? = null,
    val provider: ProviderItem? = null
)
data class ServiceAddress(val line1: String, val lat: Double, val lng: Double, val city: String = "", val state: String = "", val pincode: String = "")
data class CreateBookingRequest(
    val serviceId: String,
    val providerId: String,
    val scheduledAt: String,
    val timeSlot: String,
    val address: ServiceAddress,
    val customerNotes: String = "",
    val paymentMethod: String = "payu"
)
data class TrackingDto(
    val bookingId: String? = null,
    val status: String? = null,
    val providerLocation: Map<String, Any>? = null,
    val locationFresh: Boolean = false,
    val etaMinutes: Int? = null,
    val address: ServiceAddress? = null,
    val provider: ProviderItem? = null
)
data class ProviderServicePricingDto(
    val service: String? = null,
    val serviceFee: Double = 0.0,
    val labourCharge: Double = 0.0
)
data class ProviderBankDetailsDto(
    val accountName: String? = null,
    val accountNumber: String? = null,
    val ifsc: String? = null,
    val upiId: String? = null
)
data class ProviderProfileDto(
    val _id: String? = null,
    val fullName: String? = null,
    val shopName: String? = null,
    val verificationStatus: String? = null,
    val rejectionReason: String? = null,
    val isOnline: Boolean = false,
    val categories: List<String>? = null,
    val services: List<ServiceItem>? = null,
    val servicePricing: List<ProviderServicePricingDto>? = null,
    val travelRatePerKm: Double? = null,
    val labourCharge: Double? = null,
    val serviceRadiusKm: Double? = null,
    val bankDetails: ProviderBankDetailsDto? = null
)

interface ServDealApi {
    @POST("auth/forgot-password") suspend fun forgotPassword(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/reset-password") suspend fun resetPassword(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/register") suspend fun register(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/login") suspend fun login(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/email-otp/send") suspend fun sendEmailOtp(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/email-otp/verify") suspend fun verifyEmailOtp(@Body body: Map<String, String>): ApiResponse<Any>
    @GET("auth/me") suspend fun me(@Header("Authorization") token: String): ApiResponse<UserDto>
    @PATCH("users/me") suspend fun updateMe(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<UserDto>
    @POST("auth/logout") suspend fun logout(@Header("Authorization") token: String): ApiResponse<Any>
    @GET("users/addresses") suspend fun getAddresses(@Header("Authorization") token: String): ApiResponse<List<SavedAddress>>
    @POST("users/addresses") suspend fun addAddress(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<List<SavedAddress>>
    @DELETE("users/addresses/{id}") suspend fun deleteAddress(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<List<SavedAddress>>
    @PATCH("users/addresses/{id}/default") suspend fun setDefaultAddress(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<List<SavedAddress>>
    @GET("chats") suspend fun getChats(@Header("Authorization") token: String): ApiResponse<List<ChatDto>>
    @POST("chats") suspend fun getOrCreateChat(@Header("Authorization") token: String, @Body body: Map<String, String>): ApiResponse<ChatDto>
    @POST("chats/{id}/messages") suspend fun sendChatMessage(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, String>): ApiResponse<ChatDto>
    @GET("refunds/my") suspend fun getMyRefunds(@Header("Authorization") token: String): ApiResponse<List<RefundDto>>
    @POST("refunds/request") suspend fun requestRefund(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<RefundDto>
    @GET("refunds/admin/all") suspend fun getAdminRefunds(@Header("Authorization") token: String, @Query("status") status: String = "all"): ApiResponse<List<RefundDto>>
    @PATCH("refunds/admin/{id}/approve") suspend fun approveRefund(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<RefundDto>
    @PATCH("refunds/admin/{id}/reject") suspend fun rejectRefund(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, String>): ApiResponse<RefundDto>
    @PATCH("refunds/admin/{id}/process") suspend fun processRefund(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<Any>
    @POST("reviews") suspend fun createReview(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<ReviewDto>
    @GET("reviews") suspend fun getReviews(@Query("provider") providerId: String? = null, @Query("service") serviceId: String? = null): ApiResponse<List<ReviewDto>>
    @GET("notifications") suspend fun getNotifications(@Header("Authorization") token: String): ApiResponse<List<NotificationItem>>
    @POST("notifications/device-token") suspend fun registerFcmToken(@Header("Authorization") token: String, @Body body: Map<String, String>): ApiResponse<Any>
    @DELETE("notifications/device-token") suspend fun removeFcmToken(@Header("Authorization") token: String, @Query("token") deviceToken: String): ApiResponse<Any>
    @PATCH("notifications/read") suspend fun markNotificationsRead(@Header("Authorization") token: String, @Body body: Map<String, List<String>>): ApiResponse<Any>
    @GET("payments/wallet") suspend fun getWallet(@Header("Authorization") token: String): ApiResponse<WalletDto>
    @GET("payments/wallet/transactions") suspend fun getWalletTransactions(@Header("Authorization") token: String): ApiResponse<List<WalletTxnDto>>
    @POST("payments/order") suspend fun createPaymentOrder(@Header("Authorization") token: String, @Body body: Map<String, String>): ApiResponse<Any>
    @GET("skills") suspend fun skills(): ApiResponse<List<SkillDto>>
    @GET("jobs") suspend fun listJobs(@Query("lat") lat: Double? = null, @Query("lng") lng: Double? = null, @Query("radiusKm") radiusKm: Int = 20): ApiResponse<Any>
    @GET("jobs/mine") suspend fun myJobs(@Header("Authorization") token: String): ApiResponse<Any>
    @POST("jobs") suspend fun createJob(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<Any>
    @POST("jobs/{id}/apply") suspend fun applyToJob(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<Any>
    @GET("workers/me") suspend fun workerProfile(@Header("Authorization") token: String): ApiResponse<Any>
    @GET("workers/applications") suspend fun workerApplications(@Header("Authorization") token: String): ApiResponse<Any>
    @POST("workers/register") suspend fun registerWorker(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<Any>
    @PATCH("workers/availability") suspend fun toggleWorkerAvailability(@Header("Authorization") token: String): ApiResponse<Any>
    @GET("employers/me") suspend fun employerProfile(@Header("Authorization") token: String): ApiResponse<Any>
    @POST("employers/register") suspend fun registerEmployer(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<Any>
    @GET("admin/dashboard") suspend fun adminDashboard(@Header("Authorization") token: String): ApiResponse<AdminDashboardDto>
    @GET("admin/provider-payouts") suspend fun adminProviderPayouts(@Header("Authorization") token: String, @Query("status") status: String = "pending"): ApiResponse<List<ProviderPayoutDto>>
    @PATCH("admin/provider-payouts/{id}/release") suspend fun releaseProviderPayout(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, String>): ApiResponse<Any>
    @PATCH("admin/provider-payouts/{id}/reject") suspend fun rejectProviderPayout(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, String>): ApiResponse<Any>
    @GET("providers/me/payouts") suspend fun myProviderPayouts(@Header("Authorization") token: String): ApiResponse<MyPayoutsDto>
    @POST("providers/me/payouts") suspend fun requestProviderPayout(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<Any>
    @GET("services") suspend fun services(): ApiResponse<List<ServiceItem>>
    @GET("services/categories") suspend fun categories(): ApiResponse<List<Map<String, Any>>>
    @GET("providers/nearby") suspend fun nearbyProviders(@Query("lat") lat: Double, @Query("lng") lng: Double, @Query("category") category: String, @Query("scheduledAt") scheduledAt: String, @Query("timeSlot") timeSlot: String): ApiResponse<List<ProviderItem>>
    @GET("providers/{id}/public") suspend fun publicProviderProfile(@Path("id") providerId: String): ApiResponse<Map<String, Any>>
    @GET("providers/me") suspend fun myProviderProfile(@Header("Authorization") token: String): ApiResponse<ProviderProfileDto>
    @PATCH("providers/me") suspend fun updateProvider(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<ProviderProfileDto>
    @PATCH("providers/online") suspend fun toggleProviderOnline(@Header("Authorization") token: String): ApiResponse<Map<String, Any>>
    @PATCH("providers/location") suspend fun updateProviderLocation(@Header("Authorization") token: String, @Body location: Map<String, Double>): ApiResponse<Any>
    @GET("bookings/my") suspend fun myBookings(@Header("Authorization") token: String): ApiResponse<List<BookingItem>>
    @GET("bookings/provider") suspend fun providerBookings(@Header("Authorization") token: String): ApiResponse<List<BookingItem>>
    @POST("bookings") suspend fun createBooking(@Header("Authorization") token: String, @Body request: CreateBookingRequest): ApiResponse<BookingItem>
    @POST("payments/payu/mobile-checkout-ticket") suspend fun createMobilePayuCheckoutTicket(@Header("Authorization") token: String, @Body body: Map<String, String>): ApiResponse<MobileCheckoutTicket>
    @POST("bookings/{id}/start-otp") suspend fun requestStartOtp(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<Map<String, Any>>
    @POST("bookings/{id}/completion-otp") suspend fun requestCompletionOtp(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<Map<String, Any>>
    @GET("bookings/{id}/tracking") suspend fun bookingTracking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<TrackingDto>
    @POST("bookings/{id}/accept") suspend fun acceptBooking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/reject") suspend fun rejectBooking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/start") suspend fun startBooking(@Header("Authorization") token: String, @Path("id") id: String, @Body location: Map<String, Double>): ApiResponse<BookingItem>
    @POST("bookings/{id}/arrived") suspend fun markArrived(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/work/start") suspend fun startWork(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, String>): ApiResponse<BookingItem>
    @PATCH("bookings/{id}/location") suspend fun updateBookingLocation(@Header("Authorization") token: String, @Path("id") id: String, @Body location: Map<String, Double>): ApiResponse<Any>
    @Multipart
    @POST("bookings/{id}/work-photos")
    suspend fun uploadWorkPhoto(
        @Header("Authorization") token: String,
        @Path("id") id: String,
        @Part photo: MultipartBody.Part
    ): ApiResponse<Any>
    @POST("bookings/{id}/complete") suspend fun completeBooking(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, String>): ApiResponse<BookingItem>
    @POST("bookings/{id}/cash-payment/received") suspend fun confirmCashPayment(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
}
object Api {
    val client: ServDealApi by lazy {
        val http = OkHttpClient.Builder()
            .connectTimeout(15, java.util.concurrent.TimeUnit.SECONDS)
            .readTimeout(45, java.util.concurrent.TimeUnit.SECONDS)
            .writeTimeout(45, java.util.concurrent.TimeUnit.SECONDS)
            .callTimeout(60, java.util.concurrent.TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .addInterceptor(Interceptor { chain ->
                chain.proceed(chain.request().newBuilder().header("Accept", "application/json").build())
            })
            .build()
        Retrofit.Builder().baseUrl(BuildConfig.API_BASE_URL).client(http)
            .addConverterFactory(GsonConverterFactory.create()).build().create(ServDealApi::class.java)
    }
}
