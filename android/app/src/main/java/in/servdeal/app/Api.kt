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
    val amount: Double? = null
)
data class MobileCheckoutTicket(val checkoutUrl: String? = null, val expiresInSeconds: Int? = null)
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
data class PayuDto(val action: String? = null, val udf3: String? = null)
data class UserDto(val id: String? = null, val _id: String? = null, val name: String? = null, val email: String? = null, val phone: String? = null, val role: String? = null)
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
    val pricingQuote: ProviderPriceQuote? = null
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
data class ProviderProfileDto(
    val _id: String? = null,
    val fullName: String? = null,
    val shopName: String? = null,
    val verificationStatus: String? = null,
    val rejectionReason: String? = null,
    val isOnline: Boolean = false,
    val categories: List<String>? = null
)

interface ServDealApi {
    @POST("auth/login") suspend fun login(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/otp/send") suspend fun sendPhoneOtp(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/otp/verify") suspend fun verifyPhoneOtp(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/email-otp/send") suspend fun sendEmailOtp(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/email-otp/verify") suspend fun verifyEmailOtp(@Body body: Map<String, String>): ApiResponse<Any>
    @GET("auth/me") suspend fun me(@Header("Authorization") token: String): ApiResponse<UserDto>
    @PATCH("users/me") suspend fun updateMe(@Header("Authorization") token: String, @Body body: Map<String, Any>): ApiResponse<UserDto>
    @POST("auth/logout") suspend fun logout(@Header("Authorization") token: String): ApiResponse<Any>
    @GET("notifications") suspend fun getNotifications(@Header("Authorization") token: String): ApiResponse<List<NotificationItem>>
    @PATCH("notifications/read") suspend fun markNotificationsRead(@Header("Authorization") token: String, @Body body: Map<String, List<String>>): ApiResponse<Any>
    @GET("payments/wallet") suspend fun getWallet(@Header("Authorization") token: String): ApiResponse<WalletDto>
    @GET("payments/wallet/transactions") suspend fun getWalletTransactions(@Header("Authorization") token: String): ApiResponse<List<WalletTxnDto>>
    @POST("payments/order") suspend fun createPaymentOrder(@Header("Authorization") token: String, @Body body: Map<String, String>): ApiResponse<Any>
    @GET("services") suspend fun services(): ApiResponse<List<ServiceItem>>
    @GET("services/categories") suspend fun categories(): ApiResponse<List<Map<String, Any>>>
    @GET("providers/nearby") suspend fun nearbyProviders(@Query("lat") lat: Double, @Query("lng") lng: Double, @Query("category") category: String, @Query("scheduledAt") scheduledAt: String, @Query("timeSlot") timeSlot: String): ApiResponse<List<ProviderItem>>
    @GET("providers/{id}/public") suspend fun publicProviderProfile(@Path("id") providerId: String): ApiResponse<Map<String, Any>>
    @GET("providers/me") suspend fun myProviderProfile(@Header("Authorization") token: String): ApiResponse<ProviderProfileDto>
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
        val http = OkHttpClient.Builder().addInterceptor(Interceptor { chain ->
            chain.proceed(chain.request().newBuilder().header("Accept", "application/json").build())
        }).build()
        Retrofit.Builder().baseUrl(BuildConfig.API_BASE_URL).client(http)
            .addConverterFactory(GsonConverterFactory.create()).build().create(ServDealApi::class.java)
    }
}
