package com.servdeal.app

import okhttp3.Interceptor
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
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
    val payu: Map<String, Any>? = null,
    val advanceAmount: Double? = null,
    val walletPaidAmount: Double? = null,
    val onlinePaidAmount: Double? = null,
    val paymentId: String? = null,
    val hashName: String? = null,
    val hash: String? = null,
    val status: String? = null,
    val payment: Map<String, Any>? = null
)
data class UserDto(val id: String? = null, val name: String? = null, val email: String? = null, val phone: String? = null, val role: String? = null)
data class ServiceItem(val _id: String? = null, val name: String? = null, val slug: String? = null, val icon: String? = null, val description: String? = null, val shortDescription: String? = null, val basePrice: Double? = null)
data class BookingItem(val _id: String? = null, val bookingId: String? = null, val status: String? = null, val category: String? = null, val service: ServiceItem? = null, val customer: UserDto? = null, val scheduledAt: String? = null, val timeSlot: String? = null, val estimatedAmount: Double? = null, val customerRating: Double? = null, val customerReview: String? = null)
data class ProviderPricingQuote(val serviceFee: Double? = null, val labourCharge: Double? = null, val travelRatePerKm: Double? = null, val travelDistanceKm: Double? = null, val travelCharge: Double? = null, val estimatedTotal: Double? = null)
data class NearbyProvider(val _id: String? = null, val fullName: String? = null, val shopName: String? = null, val rating: Double? = null, val reviewCount: Int? = null, val experienceYears: Int? = null, val distance: Double? = null, val pricingQuote: ProviderPricingQuote? = null, val phone: String? = null, val profilePicture: String? = null)

interface ServDealApi {
    // Customer discovery and booking APIs use the same live backend as the website.
    @GET("providers/nearby") suspend fun nearbyProviders(
        @Query("lat") latitude: Double,
        @Query("lng") longitude: Double,
        @Query("service") serviceSlug: String? = null,
        @Query("scheduledAt") scheduledAt: String? = null,
        @Query("timeSlot") timeSlot: String? = null
    ): ApiResponse<List<NearbyProvider>>
    @GET("providers/{id}/public") suspend fun publicProviderProfile(@Path("id") providerId: String): ApiResponse<Map<String, Any>>
    @POST("bookings") suspend fun createBooking(
        @Header("Authorization") token: String,
        @Body body: Map<String, @JvmSuppressWildcards Any>
    ): ApiResponse<BookingItem>
    @GET("bookings/{id}/tracking") suspend fun bookingTracking(
        @Header("Authorization") token: String,
        @Path("id") bookingId: String
    ): ApiResponse<Map<String, Any>>
    @POST("bookings/{id}/start-otp") suspend fun requestStartOtp(
        @Header("Authorization") token: String,
        @Path("id") bookingId: String
    ): ApiResponse<Map<String, Any>>
    @POST("bookings/{id}/completion-otp") suspend fun requestCompletionOtp(
        @Header("Authorization") token: String,
        @Path("id") bookingId: String
    ): ApiResponse<Map<String, Any>>
    @PATCH("bookings/{id}/location") suspend fun updateBookingLocation(
        @Header("Authorization") token: String,
        @Path("id") bookingId: String,
        @Body body: Map<String, Double>
    ): ApiResponse<Map<String, Any>>
    @POST("payments/payu/checkout-pro/hash") suspend fun generatePayuCheckoutProHash(@Header("Authorization") token: String, @Body body: Map<String, @JvmSuppressWildcards Any>): ApiResponse<Map<String, Any>>
    @GET("payments/{paymentId}/status") suspend fun paymentStatus(@Header("Authorization") token: String, @Path("paymentId") paymentId: String): ApiResponse<Map<String, Any>>
    @POST("payments/{paymentId}/reconcile") suspend fun reconcilePayuPayment(@Header("Authorization") token: String, @Path("paymentId") paymentId: String): ApiResponse<Map<String, Any>>
    @POST("payments/verify") suspend fun verifyPayuPayment(@Header("Authorization") token: String, @Body body: Map<String, @JvmSuppressWildcards Any>): ApiResponse<Map<String, Any>>
    @POST("auth/login") suspend fun login(@Body body: Map<String, String>): ApiResponse<UserDto>
    @GET("auth/me") suspend fun me(@Header("Authorization") token: String): ApiResponse<UserDto>
    @POST("auth/logout") suspend fun logout(@Header("Authorization") token: String): ApiResponse<Any>
    @GET("services") suspend fun services(): ApiResponse<List<ServiceItem>>
    @GET("services/categories") suspend fun categories(): ApiResponse<List<Map<String, Any>>>
    @GET("bookings/my") suspend fun myBookings(@Header("Authorization") token: String): ApiResponse<List<BookingItem>>
    @POST("reviews") suspend fun createReview(@Header("Authorization") token: String, @Body body: Map<String, @JvmSuppressWildcards Any>): ApiResponse<Map<String, Any>>
    @GET("bookings/provider") suspend fun providerBookings(@Header("Authorization") token: String): ApiResponse<List<BookingItem>>
    @POST("bookings/{id}/accept") suspend fun acceptBooking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/reject") suspend fun rejectBooking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/start") suspend fun startBooking(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, Double> = emptyMap()): ApiResponse<BookingItem>
    @POST("bookings/{id}/arrived") suspend fun markArrived(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/work/start") suspend fun startWork(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, String>): ApiResponse<BookingItem>
    @Multipart @POST("bookings/{id}/work-photos") suspend fun uploadWorkPhoto(@Header("Authorization") token: String, @Path("id") id: String, @Part photo: MultipartBody.Part): ApiResponse<Map<String, Any>>
    @POST("bookings/{id}/complete") suspend fun completeBooking(@Header("Authorization") token: String, @Path("id") id: String, @Body body: Map<String, String>): ApiResponse<BookingItem>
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
