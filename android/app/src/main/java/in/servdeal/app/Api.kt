package com.servdeal.app

import okhttp3.Interceptor
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*
import okhttp3.MultipartBody

data class ApiResponse<T>(
    val success: Boolean = false,
    val data: T? = null,
    val token: String? = null,
    val refreshToken: String? = null,
    val user: UserDto? = null,
    val message: String? = null,
    val requiresPayment: Boolean = false,
    val advanceAmount: Double? = null,
    val payu: PayuDto? = null
)
data class PayuDto(val action: String? = null, val params: Map<String, String>? = null)
data class UserDto(val id: String? = null, val name: String? = null, val email: String? = null, val phone: String? = null, val role: String? = null)
data class ServiceItem(val _id: String? = null, val name: String? = null, val slug: String? = null, val icon: String? = null, val description: String? = null, val shortDescription: String? = null, val basePrice: Double? = null)
data class BookingItem(val _id: String? = null, val bookingId: String? = null, val status: String? = null, val category: String? = null, val service: ServiceItem? = null, val scheduledAt: String? = null, val timeSlot: String? = null, val estimatedAmount: Double? = null, val advanceAmount: Double? = null, val paymentStatus: String? = null, val workPhotos: List<String>? = null, val customerRating: Int? = null, val customerReview: String? = null, val provider: ProviderItem? = null)
data class ProviderItem(
    val _id: String? = null,
    val fullName: String? = null,
    val shopName: String? = null,
    val categories: List<String>? = null,
    val profilePicture: String? = null,
    val distance: Double? = null,
    val rating: Double? = null,
    val labourCharge: Double? = null,
    val travelRatePerKm: Double? = null,
    val serviceRadiusKm: Double? = null,
    val isOnline: Boolean = false,
    val verificationStatus: String? = null,
    val currentLocation: Map<String, Any>? = null
)
data class ServiceAddress(val line1: String, val lat: Double, val lng: Double)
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
    val etaMinutes: Int? = null
)

interface ServDealApi {
    @POST("auth/login") suspend fun login(@Body body: Map<String, String>): ApiResponse<Any>
    @POST("auth/register") suspend fun register(@Body body: Map<String, String>): ApiResponse<Any>
    @GET("auth/me") suspend fun me(@Header("Authorization") token: String): ApiResponse<UserDto>
    @GET("services") suspend fun services(): ApiResponse<List<ServiceItem>>
    @GET("services/categories") suspend fun categories(): ApiResponse<List<Map<String, Any>>>
    @GET("providers/me") suspend fun providerProfile(@Header("Authorization") token: String): ApiResponse<ProviderItem>
    @PATCH("providers/online") suspend fun toggleProviderOnline(@Header("Authorization") token: String): ApiResponse<Map<String, Boolean>>
    @GET("providers/nearby") suspend fun nearbyProviders(@Query("lat") lat: Double, @Query("lng") lng: Double, @Query("service") serviceSlug: String): ApiResponse<List<ProviderItem>>
    @GET("bookings/my") suspend fun myBookings(@Header("Authorization") token: String): ApiResponse<List<BookingItem>>
    @GET("bookings/provider") suspend fun providerBookings(@Header("Authorization") token: String): ApiResponse<List<BookingItem>>
    @POST("bookings") suspend fun createBooking(@Header("Authorization") token: String, @Body body: CreateBookingRequest): ApiResponse<BookingItem>
    @GET("bookings/{id}/tracking") suspend fun tracking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<TrackingDto>
    @Multipart
    @POST("bookings/{id}/work-photos")
    suspend fun uploadWorkPhoto(@Header("Authorization") token: String, @Path("id") id: String, @Part photo: MultipartBody.Part): ApiResponse<Map<String, Any>>
    @POST("reviews")
    suspend fun createReview(@Header("Authorization") token: String, @Body body: Map<String, @JvmSuppressWildcards Any>): ApiResponse<Map<String, Any>>
    @POST("bookings/{id}/accept") suspend fun acceptBooking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/reject") suspend fun rejectBooking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/start") suspend fun startBooking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/arrived") suspend fun markArrived(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/work/start") suspend fun startWork(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @POST("bookings/{id}/complete") suspend fun completeBooking(@Header("Authorization") token: String, @Path("id") id: String): ApiResponse<BookingItem>
    @PATCH("providers/location") suspend fun updateProviderLocation(@Header("Authorization") token: String, @Body location: Map<String, Double>): ApiResponse<Any>
    @PATCH("bookings/{id}/location") suspend fun updateBookingLocation(@Header("Authorization") token: String, @Path("id") id: String, @Body location: Map<String, Double>): ApiResponse<Any>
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
