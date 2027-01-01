package com.servdeal.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.compose.ui.res.painterResource
import androidx.compose.foundation.Image
import androidx.compose.foundation.rememberScrollState
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import androidx.activity.ComponentActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.ActivityCompat
import androidx.compose.foundation.background
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody

private val Orange = Color(0xFFFF7A00)
private val Navy = Color(0xFF10264A)
private val Canvas = Color(0xFFF6F7F9)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(246,247,249)
        window.navigationBarColor = android.graphics.Color.WHITE
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel("servdeal_updates", "ServDeal updates", NotificationManager.IMPORTANCE_DEFAULT)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        setContent { MaterialTheme(colorScheme = lightColorScheme(primary=Orange, secondary=Navy, background=Canvas)) { ServDealApp() } }
    }
}

class ServViewModel : ViewModel() {
    var services by mutableStateOf<List<ServiceItem>>(emptyList()); private set
    var bookings by mutableStateOf<List<BookingItem>>(emptyList()); private set
    var token by mutableStateOf<String?>(null); private set
    var userId by mutableStateOf<String?>(null); private set
    var userName by mutableStateOf("Guest"); private set
    var userRole by mutableStateOf("guest"); private set
    var loading by mutableStateOf(false); private set
    var emailOtpReady by mutableStateOf(false); private set
    var message by mutableStateOf("")
    var providerProfile by mutableStateOf<ProviderProfileDto?>(null); private set
    var customerLocation by mutableStateOf<Pair<Double, Double>?>(null); private set
    var nearbyProviders by mutableStateOf<List<ProviderItem>>(emptyList()); private set
    var notifications by mutableStateOf<List<NotificationItem>>(emptyList()); private set
    var wallet by mutableStateOf<WalletDto?>(null); private set
    var walletTransactions by mutableStateOf<List<WalletTxnDto>>(emptyList()); private set
    val trackingByBooking = mutableStateMapOf<String, TrackingDto>()
    private var servicesLoadJob: kotlinx.coroutines.Job? = null
    private var servicesLoadedAt: Long = 0L

    init { loadServices() }

    fun restoreSession(context: Context) {
        val savedToken = SessionStore(context).readAccessToken() ?: return
        viewModelScope.launch {
            try {
                val response = Api.client.me("Bearer $savedToken")
                val user = response.data ?: response.user ?: throw IllegalStateException("Your saved session has expired. Please sign in again.")
                val restoredRole = user.role ?: "customer"
                if (restoredRole != BuildConfig.APP_ROLE) {
                    SessionStore(context).clear()
                    token = null
                    userId = null
                    userRole = "guest"
                    userName = "Guest"
                    message = "This is a $restoredRole account. Please use the ServDeal ${if (restoredRole == "provider") "Provider" else "Customer"} app."
                    return@launch
                }
                token = savedToken
                userName = user.name ?: "ServDeal User"
                userId = user.id ?: user._id
                userRole = user.role ?: "customer"
                loadBookings()
                if (userRole == "provider") loadProviderProfile()
                // Notifications and wallet are loaded once by ServDealApp's token observer.
                FcmTokenRegistrar.refresh(context)
                NotificationSyncWorker.schedule(context)
            } catch (_: Exception) {
                SessionStore(context).clear()
                token = null
                userId = null
                userRole = "guest"
                userName = "Guest"
            }
        }
    }
    fun loadServices(force: Boolean = false) {
        if (servicesLoadJob?.isActive == true) return
        if (!force && services.isNotEmpty() && System.currentTimeMillis() - servicesLoadedAt < 5 * 60 * 1000L) return
        servicesLoadJob = viewModelScope.launch {
            loading = services.isEmpty()
            try {
                val result = Api.client.services().data.orEmpty()
                services = result
                servicesLoadedAt = System.currentTimeMillis()
                message = if (result.isEmpty()) "Services are temporarily unavailable. Please retry." else ""
            } catch (e: Exception) {
                message = when (e) {
                    is java.net.SocketTimeoutException -> "ServDeal server is taking too long. Please retry in a moment."
                    is java.net.UnknownHostException -> "Internet connection is unavailable. Check your network and retry."
                    is java.io.IOException -> "Connection interrupted. Check your internet and retry."
                    else -> e.message?.takeIf { it.isNotBlank() } ?: "Unable to load services right now."
                }
            } finally {
                loading = false
                servicesLoadJob = null
            }
        }
    }
    private fun establishSession(context: Context, response: ApiResponse<Any>) {
        val actualRole = response.user?.role ?: "customer"
        if (actualRole != BuildConfig.APP_ROLE) {
            throw IllegalStateException("This is a $actualRole account. Please use the ServDeal ${if (actualRole == "provider") "Provider" else "Customer"} app.")
        }
        val accessToken = response.token ?: throw IllegalStateException("Authentication response did not include a secure access token.")
        SessionStore(context).saveAccessToken(accessToken)
        token = accessToken
        userName = response.user?.name ?: "ServDeal User"
        userId = response.user?.id ?: response.user?._id
        userRole = response.user?.role ?: "customer"
        loadBookings()
        if (userRole == "provider") loadProviderProfile()
        // Notifications and wallet are loaded once by ServDealApp's token observer.
        FcmTokenRegistrar.refresh(context)
        NotificationSyncWorker.schedule(context)
        message = "Welcome to ServDeal."
    }

    fun login(context: Context, email:String,password:String) { viewModelScope.launch { loading=true; try {
        val r=Api.client.login(mapOf("email" to email,"password" to password))
        establishSession(context, r)
    } catch(e:Exception){ message=e.message ?: "Login failed" } finally { loading=false } } }

    fun sendEmailOtp(email: String) { viewModelScope.launch { loading=true; emailOtpReady=false; try {
        val r = Api.client.sendEmailOtp(mapOf("email" to email.trim()))
        if (!r.success || (r.message?.contains("if an account exists", ignoreCase = true) == true)) throw IllegalStateException("No registered account was found for this email, or delivery was not confirmed.")
        emailOtpReady = true
        message = r.message ?: "OTP sent. Check your email inbox and spam folder."
    } catch(e:Exception) { emailOtpReady=false; message = e.message ?: "Could not send email OTP." } finally { loading=false } } }

    fun verifyEmailOtp(context: Context, email: String, otp: String) { viewModelScope.launch { loading=true; try {
        val r = Api.client.verifyEmailOtp(mapOf("email" to email.trim(), "otp" to otp.trim()))
        establishSession(context, r)
    } catch(e:Exception) { message = e.message ?: "Email OTP verification failed." } finally { loading=false } } }

    fun forgotPassword(email: String) { viewModelScope.launch { loading=true; try {
        val r = Api.client.forgotPassword(mapOf("email" to email.trim()))
        message = r.message ?: "If the account exists, a password reset OTP has been sent."
    } catch(e: Exception) { message = e.message ?: "Could not send password reset OTP." } finally { loading=false } } }

    fun resetPassword(email: String, otp: String, newPassword: String) { viewModelScope.launch { loading=true; try {
        val r = Api.client.resetPassword(mapOf("email" to email.trim(), "otp" to otp.trim(), "password" to newPassword))
        message = r.message ?: "Password updated. You can now sign in."
    } catch(e: Exception) { message = e.message ?: "Password reset failed." } finally { loading=false } } }

    fun register(context: Context, name: String, email: String, phone: String, password: String, role: String) { viewModelScope.launch { loading=true; try {
        val r = Api.client.register(mapOf("name" to name.trim(), "email" to email.trim(), "phone" to phone.trim(), "password" to password, "role" to BuildConfig.APP_ROLE))
        establishSession(context, r)
    } catch(e:Exception) { message = e.message ?: "Registration failed." } finally { loading=false } } }

    fun loadNotifications() {
        val auth = "Bearer ${token ?: ""}"
        if (token.isNullOrBlank()) return
        viewModelScope.launch {
            try { notifications = Api.client.getNotifications(auth).data ?: emptyList() }
            catch (e: Exception) { message = e.message ?: "Could not load notifications" }
        }
    }

    fun markNotificationsRead() {
        val auth = "Bearer ${token ?: ""}"
        val ids = notifications.filter { !it.isRead }.mapNotNull { it._id }
        if (token.isNullOrBlank() || ids.isEmpty()) return
        viewModelScope.launch {
            try {
                Api.client.markNotificationsRead(auth, mapOf("ids" to ids))
                notifications = notifications.map { if (it._id in ids) it.copy(isRead = true) else it }
            } catch (e: Exception) { message = e.message ?: "Could not update notifications" }
        }
    }

    fun loadWallet() {
        val auth = "Bearer ${token ?: ""}"
        if (token.isNullOrBlank()) return
        viewModelScope.launch {
            try {
                wallet = Api.client.getWallet(auth).data
                walletTransactions = Api.client.getWalletTransactions(auth).data ?: emptyList()
            } catch (e: Exception) { message = e.message ?: "Could not load wallet" }
        }
    }

    fun topUpWallet(context: Context, amountText: String) {
        val amount = amountText.toDoubleOrNull()
        if (amount == null || amount < 1.0 || amount > 100000.0) {
            message = "Enter a wallet top-up amount between ₹1 and ₹1,00,000."
            return
        }
        viewModelScope.launch {
            loading = true
            try {
                val auth = "Bearer ${token ?: ""}"
                val order = Api.client.createPaymentOrder(auth, mapOf("purpose" to "wallet", "amount" to amount.toString()))
                val paymentId = order.paymentId ?: throw IllegalStateException("Secure payment reference was not returned.")
                val ticket = Api.client.createMobilePayuCheckoutTicket(auth, mapOf("paymentId" to paymentId))
                val checkoutUrl = ticket.data?.checkoutUrl ?: throw IllegalStateException("Secure PayU checkout could not be created.")
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(checkoutUrl)))
                message = "Secure PayU checkout opened. Complete payment and return to refresh your wallet."
            } catch (e: Exception) { message = e.message ?: "Wallet top-up could not be started." }
            finally { loading = false }
        }
    }

    fun updateDisplayName(value: String) { userName = value }

    fun setNotificationsEnabled(enabled: Boolean) {
        val auth = "Bearer ${token ?: ""}"
        if (token.isNullOrBlank()) return
        viewModelScope.launch {
            try { Api.client.updateMe(auth, mapOf("notificationsEnabled" to enabled)) }
            catch (e: Exception) { message = e.message ?: "Could not save notification preference" }
        }
    }
    fun loadProviderProfile() {
        viewModelScope.launch {
            try {
                providerProfile = Api.client.myProviderProfile("Bearer ${token ?: ""}").data
            } catch (e: Exception) {
                message = e.message ?: "Could not load provider profile"
            }
        }
    }
    fun captureProviderLocation(context: Context) {
        if (userRole != "provider" || token.isNullOrBlank()) {
            message = "Sign in with your provider account first."
            return
        }
        val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) {
            message = "Allow location permission to update your provider GPS."
            return
        }
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val providerName = when {
            manager.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
            manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
            else -> null
        }
        if (providerName == null) {
            message = "Turn on Location/GPS and try again."
            return
        }
        fun saveLocation(location: Location?) {
            if (location == null || System.currentTimeMillis() - location.time > 2 * 60 * 1000) {
                message = "Could not get a fresh GPS fix. Turn on Location and retry."
                return
            }
            viewModelScope.launch {
                try {
                    Api.client.updateProviderLocation(
                        "Bearer ${token ?: ""}",
                        mapOf("lat" to location.latitude, "lng" to location.longitude)
                    )
                    message = "Provider GPS location updated successfully."
                    loadProviderProfile()
                } catch (e: Exception) {
                    message = e.message ?: "Could not save provider location."
                }
            }
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                manager.getCurrentLocation(providerName, CancellationSignal(), context.mainExecutor) { location ->
                    saveLocation(location)
                }
            } else {
                @Suppress("DEPRECATION")
                saveLocation(manager.getLastKnownLocation(providerName))
            }
        } catch (e: SecurityException) {
            message = "Location permission is required."
        } catch (e: Exception) {
            message = e.message ?: "Unable to read GPS location."
        }
    }

    fun captureCustomerLocation(context: Context) {
        val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) {
            message = "Allow location permission to find nearby providers."
            return
        }
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val providerName = when {
            manager.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
            manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
            else -> null
        }
        if (providerName == null) {
            message = "Turn on Location/GPS and try again."
            return
        }
        fun saveLocation(location: Location?) {
            if (location == null || System.currentTimeMillis() - location.time > 2 * 60 * 1000) {
                message = "A fresh GPS fix was not available. Please retry."
                return
            }
            customerLocation = location.latitude to location.longitude
            message = "Your live location is ready."
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                manager.getCurrentLocation(providerName, CancellationSignal(), context.mainExecutor) { location -> saveLocation(location) }
            } else {
                @Suppress("DEPRECATION")
                saveLocation(manager.getLastKnownLocation(providerName))
            }
        } catch (e: SecurityException) {
            message = "Location permission is required."
        } catch (e: Exception) {
            message = e.message ?: "Unable to read customer GPS."
        }
    }

    fun loadNearbyProviders(serviceSlug: String, date: String, time: String) {
        val location = customerLocation
        if (location == null) { message = "Capture your live location first."; return }
        val scheduleDate = try {
            SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).apply { isLenient = false }.parse("$date $time")
        } catch (_: Exception) { null }
        if (scheduleDate == null || scheduleDate.time <= System.currentTimeMillis()) {
            message = "Choose a valid future date and time (YYYY-MM-DD, HH:MM)."
            return
        }
        val scheduledAt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(scheduleDate)
        viewModelScope.launch {
            loading = true
            try {
                nearbyProviders = Api.client.nearbyProviders(location.first, location.second, serviceSlug, scheduledAt, time).data ?: emptyList()
                message = if (nearbyProviders.isEmpty()) "No verified, online provider is available within 20 km for this time." else "Found ${nearbyProviders.size} available provider(s) within 20 km."
            } catch (e: Exception) {
                nearbyProviders = emptyList()
                message = e.message ?: "Could not find nearby providers."
            } finally { loading = false }
        }
    }

    fun createCustomerBooking(
        context: Context,
        service: ServiceItem,
        providerId: String,
        date: String,
        time: String,
        addressLine: String,
        city: String,
        paymentMethod: String
    ) {
        val location = customerLocation
        if (location == null) { message = "Capture your live location before booking."; return }
        val scheduleDate = try {
            SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).apply { isLenient = false }.parse("$date $time")
        } catch (_: Exception) { null }
        if (scheduleDate == null || scheduleDate.time <= System.currentTimeMillis()) {
            message = "Choose a valid future date and time."
            return
        }
        val scheduledAt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(scheduleDate)
        if (addressLine.isBlank() || city.isBlank()) { message = "Enter your complete service address and city."; return }
        viewModelScope.launch {
            loading = true
            try {
                val auth = "Bearer ${token ?: ""}"
                val response = Api.client.createBooking(
                    auth,
                    CreateBookingRequest(
                        serviceId = service._id ?: service.slug.orEmpty(),
                        providerId = providerId,
                        scheduledAt = scheduledAt,
                        timeSlot = time,
                        address = ServiceAddress(addressLine.trim(), location.first, location.second, city.trim()),
                        paymentMethod = paymentMethod
                    )
                )
                if (response.requiresPayment) {
                    val paymentId = response.payu?.udf3 ?: throw IllegalStateException("PayU payment reference was not returned. Contact support before retrying.")
                    val ticket = Api.client.createMobilePayuCheckoutTicket(auth, mapOf("paymentId" to paymentId))
                    val checkoutUrl = ticket.data?.checkoutUrl ?: throw IllegalStateException("Secure PayU checkout link could not be created.")
                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(checkoutUrl)))
                    message = "Secure PayU checkout opened in your browser. Complete payment there, then return and refresh Bookings."
                } else {
                    message = "Booking confirmed! Your wallet covered the complete advance."
                }
                loadBookings()
            } catch (e: Exception) {
                message = e.message ?: "Booking could not be completed."
            } finally { loading = false }
        }
    }


    fun captureBookingLocation(context: Context, bookingId: String) {
        val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) { message = "Allow GPS permission to share your live journey."; return }
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val source = when {
            manager.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
            manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
            else -> null
        }
        if (source == null) { message = "Turn on GPS to update your live journey."; return }
        fun send(location: Location?) {
            if (location == null || System.currentTimeMillis() - location.time > 90_000) {
                message = "Fresh GPS fix unavailable. Please retry."
                return
            }
            viewModelScope.launch {
                try {
                    Api.client.updateBookingLocation(
                        "Bearer ${token ?: ""}", bookingId,
                        mapOf("lat" to location.latitude, "lng" to location.longitude)
                    )
                    message = "Live journey location sent to the customer."
                } catch (e: Exception) { message = e.message ?: "Could not update journey location." }
            }
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                manager.getCurrentLocation(source, CancellationSignal(), context.mainExecutor) { location -> send(location) }
            } else {
                @Suppress("DEPRECATION")
                send(manager.getLastKnownLocation(source))
            }
        } catch (e: Exception) { message = e.message ?: "Unable to read GPS." }
    }

    fun toggleProviderOnline() {
        viewModelScope.launch {
            loading = true
            try {
                val response = Api.client.toggleProviderOnline("Bearer ${token ?: ""}")
                providerProfile = providerProfile?.copy(isOnline = response.data?.get("isOnline") as? Boolean ?: providerProfile?.isOnline ?: false)
                message = if (providerProfile?.isOnline == true) "You are now online." else "You are now offline."
                loadProviderProfile()
            } catch (e: Exception) {
                message = e.message ?: "Could not change online status."
            } finally {
                loading = false
            }
        }
    }
    fun loadBookings() { viewModelScope.launch { try { val auth="Bearer ${token ?: ""}"; bookings=if(userRole=="provider") Api.client.providerBookings(auth).data ?: emptyList() else Api.client.myBookings(auth).data ?: emptyList(); message="" } catch(e:Exception){ message=e.message ?: "Could not load bookings" } } }
    fun loadTracking(bookingId:String) { viewModelScope.launch { try { val r=Api.client.bookingTracking("Bearer ${token ?: ""}",bookingId); r.data?.let { trackingByBooking[bookingId]=it }; message="" } catch(e:Exception) { message=e.message ?: "Tracking is not available yet" } } }
    fun providerAction(bookingId:String, action:String, otp:String = "") { viewModelScope.launch { loading=true; try { val auth="Bearer ${token ?: ""}"; when(action) { "accept" -> Api.client.acceptBooking(auth,bookingId); "reject" -> Api.client.rejectBooking(auth,bookingId); "start" -> Api.client.startBooking(auth,bookingId, emptyMap()); "arrived" -> Api.client.markArrived(auth,bookingId); "work" -> Api.client.startWork(auth,bookingId, mapOf("otp" to otp)); "complete" -> Api.client.completeBooking(auth,bookingId, mapOf("otp" to otp)); "cash" -> Api.client.confirmCashPayment(auth,bookingId) }; message="Booking updated"; loadBookings() } catch(e:Exception) { message=e.message ?: "Booking update failed" } finally { loading=false } } }
    fun requestCustomerOtp(bookingId:String, purpose:String) { viewModelScope.launch { loading=true; try { val auth="Bearer ${token ?: ""}"; val result=if(purpose=="start") Api.client.requestStartOtp(auth,bookingId) else Api.client.requestCompletionOtp(auth,bookingId); message=result.message ?: "OTP sent to your registered email." } catch(e:Exception) { message=e.message ?: "Could not send OTP." } finally { loading=false } } }
    fun completeWithPhoto(context: Context, bookingId: String, uri: Uri, otp: String) {
        viewModelScope.launch {
            loading = true
            try {
                val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    ?: throw IllegalStateException("Unable to read the selected work photo.")
                if (bytes.isEmpty()) throw IllegalStateException("The selected photo is empty.")
                val mimeType = context.contentResolver.getType(uri) ?: "image/jpeg"
                val requestBody = bytes.toRequestBody(mimeType.toMediaType())
                val photo = MultipartBody.Part.createFormData(
                    "photo",
                    "completion-${System.currentTimeMillis()}.jpg",
                    requestBody
                )
                val auth = "Bearer ${token ?: ""}"
                Api.client.uploadWorkPhoto(auth, bookingId, photo)
                Api.client.completeBooking(auth, bookingId, mapOf("otp" to otp))
                message = "Work photo uploaded and job completed."
                loadBookings()
            } catch (e: Exception) {
                message = e.message ?: "Could not upload the work photo."
            } finally {
                loading = false
            }
        }
    }
    fun logout(context: Context){ val auth = "Bearer ${token ?: ""}"; viewModelScope.launch { try { if (token != null) Api.client.logout(auth) } catch (_: Exception) {} }; SessionStore(context).clear(); NotificationSyncWorker.cancel(context); token=null; userId=null; userName="Guest"; userRole="guest"; bookings=emptyList(); providerProfile=null; notifications=emptyList(); wallet=null; walletTransactions=emptyList(); trackingByBooking.clear() }
}

@Composable fun ServDealApp(vm: ServViewModel = viewModel()) {
    val context = LocalContext.current
    var bookingService by remember { mutableStateOf<ServiceItem?>(null) }
    var tab by remember { mutableStateOf(0) }
    var selected by remember { mutableStateOf<ServiceItem?>(null) }
    var showLogin by remember { mutableStateOf(false) }
    var notificationsOpen by remember { mutableStateOf(false) }
    var showOnboarding by remember { mutableStateOf(!context.getSharedPreferences("servdeal_app", Context.MODE_PRIVATE).getBoolean("onboarding_complete", false)) }

    val locationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        if (grants.values.any { it }) {
            when {
                vm.userRole == "customer" -> vm.captureCustomerLocation(context)
                vm.userRole == "worker" || vm.userRole == "employer" -> vm.captureCustomerLocation(context)
                vm.userRole == "provider" -> vm.captureProviderLocation(context)
                else -> vm.message = "Location permission is not needed for this account action."
            }
        } else vm.message = "Location permission denied. You can allow it later from Android Settings."
    }
    val notificationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        context.getSharedPreferences("servdeal_app", Context.MODE_PRIVATE).edit().putBoolean("notifications_enabled", granted).apply()
        if (vm.token != null) vm.setNotificationsEnabled(granted)
        vm.message = if (granted) "ServDeal notifications enabled." else "Notifications are off. You can enable them later in Android Settings."
    }

    LaunchedEffect(Unit) { vm.restoreSession(context) }
    LaunchedEffect(vm.token) {
        if (vm.token != null) {
            showLogin = false
            vm.loadNotifications()
            vm.loadWallet()
            NotificationSyncWorker.schedule(context)
            val preference = context.getSharedPreferences("servdeal_app", Context.MODE_PRIVATE).getBoolean("notifications_enabled", false)
            if (preference) vm.setNotificationsEnabled(true)
        } else {
            NotificationSyncWorker.cancel(context)
        }
    }

    if (showOnboarding) {
        OnboardingContent(
            onEnableNotifications = {
                if (Build.VERSION.SDK_INT >= 33) notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                else {
                    context.getSharedPreferences("servdeal_app", Context.MODE_PRIVATE).edit().putBoolean("notifications_enabled", true).apply()
                    if (vm.token != null) vm.setNotificationsEnabled(true)
                    vm.message = "ServDeal notifications are enabled."
                }
            },
            onFinish = {
                context.getSharedPreferences("servdeal_app", Context.MODE_PRIVATE).edit().putBoolean("onboarding_complete", true).apply()
                showOnboarding = false
            }
        )
        return
    }

    val navItems = when (BuildConfig.APP_ROLE) {
        "provider" -> listOf("Bookings", "Services", "Payouts", "Account")
        "worker" -> listOf("Find Jobs", "Applications", "Profile", "Account")
        else -> listOf("Home", "Services", "Bookings", "Wallet", "Account")
    }

    Scaffold(containerColor = Canvas, bottomBar = {
        NavigationBar(containerColor = Color.White) {
            navItems.forEachIndexed { i, label ->
                NavigationBarItem(
                    selected = tab == i,
                    onClick = { tab = i; selected = null; notificationsOpen = false },
                    icon = {
                        Icon(when (label) {
                            "Home", "Overview" -> Icons.Default.Home
                            "Services", "Find Jobs", "Catalogue" -> Icons.Default.Search
                            "Bookings", "Applications" -> Icons.Default.CalendarMonth
                            "Wallet", "Payouts" -> Icons.Default.AccountBalanceWallet
                            "Refunds" -> Icons.Default.ReceiptLong
                            "My Jobs", "Post Job" -> Icons.Default.Work
                            else -> Icons.Default.Person
                        }, null)
                    },
                    label = { Text(label) }
                )
            }
        }
    }) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            Row(
                Modifier.fillMaxWidth().background(Color.White).padding(horizontal = 18.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Image(painterResource(R.drawable.servdeal_logo), contentDescription = "Official ServDeal logo", modifier = Modifier.size(48.dp))
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(when (BuildConfig.APP_ROLE) { "provider" -> "ServDeal Provider"; "worker" -> "ServDeal Worker"; else -> "ServDeal Customer" }, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = Navy)
                    Text("FIXING PROBLEMS, DELIVERING TRUST", fontSize = 8.sp, color = Color.Gray, letterSpacing = 1.sp)
                }
                IconButton(onClick = {
                    if (vm.token == null) showLogin = true
                    else { notificationsOpen = true; vm.loadNotifications() }
                }) {
                    Icon(Icons.Default.NotificationsNone, contentDescription = "Notifications", tint = Navy)
                }
            }
            when {
                notificationsOpen -> NotificationCenterContent(
                    vm = vm,
                    onBack = { notificationsOpen = false },
                    onMarkRead = { vm.markNotificationsRead() },
                    onRefresh = { vm.loadNotifications() }
                )
                bookingService != null -> BookingFlowContent(
                    vm, bookingService!!, context,
                    onBack = { bookingService = null },
                    onRequestLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }
                )
                selected != null -> ServiceDetail(
                    selected!!,
                    onBack = { selected = null },
                    onLogin = { showLogin = true },
                    loggedIn = vm.token != null,
                    canBook = vm.token != null && vm.userRole == "customer",
                    onBook = { bookingService = selected; selected = null }
                )
                vm.userRole == "provider" -> when (tab) {
                    0 -> BookingContent(vm, onLogin = { showLogin = true })
                    1 -> ProviderServicesWorkspace(vm)
                    2 -> ProviderPayoutWorkspace(vm)
                    else -> AccountContent(vm, context, onLogin = { showLogin = true }, onCaptureLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }, onToggleOnline = { vm.toggleProviderOnline() })
                }
                vm.userRole == "worker" -> if (tab == 3) AccountContent(vm, context, onLogin = { showLogin = true }, onCaptureLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }, onToggleOnline = { vm.toggleProviderOnline() }) else WorkerWorkspace(vm, context, tab, onRequestLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) })
                vm.userRole == "employer" -> if (tab == 3) AccountContent(vm, context, onLogin = { showLogin = true }, onCaptureLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }, onToggleOnline = { vm.toggleProviderOnline() }) else EmployerWorkspace(vm, context, tab, onRequestLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) })
                vm.userRole == "admin" || vm.userRole == "superadmin" -> if (tab == 3) AccountContent(vm, context, onLogin = { showLogin = true }, onCaptureLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }, onToggleOnline = { vm.toggleProviderOnline() }) else AdminWorkspace(vm, tab)
                vm.userRole == "employee" -> if (tab == 1) AccountContent(vm, context, onLogin = { showLogin = true }, onCaptureLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }, onToggleOnline = { vm.toggleProviderOnline() }) else EmployeeWorkspace(vm)
                else -> if (BuildConfig.APP_ROLE == "provider") {
                    Column(
                        Modifier.fillMaxSize().padding(24.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Image(painterResource(R.drawable.servdeal_logo), contentDescription = "ServDeal Provider", modifier = Modifier.size(144.dp))
                        Spacer(Modifier.height(20.dp))
                        Text("Your business. Your bookings. One app.", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Navy)
                        Spacer(Modifier.height(8.dp))
                        Text("Manage service requests, availability, customer bookings and payouts from your ServDeal Provider workspace.", color = Color.Gray, fontSize = 14.sp)
                        Spacer(Modifier.height(22.dp))
                        Button(onClick = { showLogin = true }, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Orange)) {
                            Text("Sign in as a provider", fontWeight = FontWeight.Bold)
                        }
                    }
                } else if (BuildConfig.APP_ROLE == "worker") {
                    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                        Image(painterResource(R.drawable.servdeal_logo), contentDescription = "ServDeal Worker", modifier = Modifier.size(144.dp))
                        Spacer(Modifier.height(20.dp))
                        Text("Find work. Build trust. Grow your earnings.", fontSize = 23.sp, fontWeight = FontWeight.ExtraBold, color = Navy)
                        Spacer(Modifier.height(8.dp))
                        Text("Discover nearby jobs, manage applications and build your verified worker profile.", color = Color.Gray, fontSize = 14.sp)
                        Spacer(Modifier.height(22.dp))
                        Button(onClick = { showLogin = true }, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Orange)) {
                            Text("Sign in as a worker", fontWeight = FontWeight.Bold)
                        }
                    }
                } else when (tab) {
                    0, 1 -> HomeContent(vm, onSelect = { selected = it })
                    2 -> BookingContent(vm, onLogin = { showLogin = true })
                    3 -> WalletContent(vm, onRefresh = { vm.loadWallet() }, onTopUp = { amount -> vm.topUpWallet(context, amount) })
                    else -> AccountContent(vm, context, onLogin = { showLogin = true }, onCaptureLocation = { locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }, onToggleOnline = { vm.toggleProviderOnline() })
                }
            }
        }
    }
    if (showLogin) LoginDialog(
        onDismiss = { showLogin = false },
        onPasswordLogin = { email, password -> vm.login(context, email, password) },
        onSendEmailOtp = { email -> vm.sendEmailOtp(email) },
        onVerifyEmailOtp = { email, otp -> vm.verifyEmailOtp(context, email, otp) },
        onRegister = { name, email, phone, password, role -> vm.register(context, name, email, phone, password, role) },
        onForgotPassword = { email -> vm.forgotPassword(email) },
        onResetPassword = { email, otp, password -> vm.resetPassword(email, otp, password); showLogin = false },
        loading = vm.loading,
        message = vm.message,
        emailOtpReady = vm.emailOtpReady
    )
}

@Composable private fun HomeContent(vm:ServViewModel,onSelect:(ServiceItem)->Unit) {
    LazyColumn(contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
        item {
            Column(Modifier.fillMaxWidth().background(
                brush = androidx.compose.ui.graphics.Brush.linearGradient(listOf(Color(0xFF10264A), Color(0xFF183C70), Color(0xFF0B1F4D))),
                shape = RoundedCornerShape(26.dp)
            ).padding(22.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.background(Color.White.copy(alpha = .12f), RoundedCornerShape(50)).padding(horizontal = 11.dp, vertical = 6.dp)) {
                        Text("SERVDEAL • TRUSTED LOCAL HELP", color = Color(0xFFFFC58F), fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = .8.sp)
                    }
                    Spacer(Modifier.weight(1f))
                    Icon(Icons.Default.VerifiedUser, contentDescription = null, tint = Color(0xFFFFC58F), modifier = Modifier.size(22.dp))
                }
                Spacer(Modifier.height(18.dp))
                Text("Your home.\nOur trusted experts.",fontSize=29.sp,lineHeight=35.sp,fontWeight=FontWeight.ExtraBold,color=Color.White)
                Spacer(Modifier.height(9.dp))
                Text("Book verified professionals for repairs, cleaning and everyday services — right at your doorstep.",color=Color.White.copy(alpha=.82f),fontSize=13.sp,lineHeight=19.sp)
                Spacer(Modifier.height(18.dp))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(onClick={vm.loadServices(force = true)},colors=ButtonDefaults.buttonColors(containerColor=Orange),shape=RoundedCornerShape(13.dp)) { Text("Explore services", fontWeight=FontWeight.Bold) }
                    Text("Verified • Convenient • Secure", color=Color.White.copy(alpha=.78f), fontSize=10.sp)
                }
                Spacer(Modifier.height(17.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Trusted pros", "Easy booking", "Live updates").forEach { label ->
                        Box(Modifier.weight(1f).background(Color.White.copy(alpha=.10f), RoundedCornerShape(10.dp)).padding(vertical=9.dp), contentAlignment=Alignment.Center) {
                            Text(label, color=Color.White, fontSize=10.sp, fontWeight=FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
        item { Text("Popular services",fontSize=20.sp,fontWeight=FontWeight.Bold,color=Navy) }
        if(vm.loading && vm.services.isEmpty()) item { LinearProgressIndicator(Modifier.fillMaxWidth(),color=Orange) }
        if(vm.services.isEmpty()) item { EmptyState(vm.message.ifBlank{"Services are loading from the live ServDeal server."}, onRetry={vm.loadServices()}) }
        items(vm.services.take(30), key = { it._id ?: it.slug ?: it.name.orEmpty() }) { service ->
            Card(Modifier.fillMaxWidth().clickable{onSelect(service)},shape=RoundedCornerShape(16.dp),colors=CardDefaults.cardColors(containerColor=Color.White)) {
                Row(Modifier.padding(16.dp),verticalAlignment=Alignment.CenterVertically) {
                    Box(Modifier.size(50.dp).background(Color(0xFFFFF1E5),RoundedCornerShape(14.dp)),contentAlignment=Alignment.Center){Icon(Icons.Default.Handyman,null,tint=Orange)}
                    Spacer(Modifier.width(14.dp));Column(Modifier.weight(1f)){Text(service.name ?: "Home service",fontWeight=FontWeight.Bold,color=Navy,fontSize=16.sp);Text(service.shortDescription ?: service.description ?: "Professional service",color=Color.Gray,fontSize=12.sp,maxLines=2)}
                    Text(if((service.basePrice ?: 0.0)>0) "₹${service.basePrice}" else "View",fontWeight=FontWeight.Bold,color=Orange)
                }
            }
        }
        item { Text("Live data from ServDeal API • Secure account • Real booking records",fontSize=11.sp,color=Color.Gray) }
    }
}

@Composable private fun ServiceDetail(item:ServiceItem,onBack:()->Unit,onLogin:()->Unit,loggedIn:Boolean,canBook:Boolean,onBook:()->Unit) {
    Column(Modifier.fillMaxSize().padding(20.dp)) {
        Text("‹  Back",Modifier.clickable{onBack()},color=Orange,fontWeight=FontWeight.Bold)
        Spacer(Modifier.height(22.dp));Box(Modifier.size(76.dp).background(Color(0xFFFFF1E5),RoundedCornerShape(20.dp)),contentAlignment=Alignment.Center){Icon(Icons.Default.HomeRepairService,null,tint=Orange,modifier=Modifier.size(38.dp))}
        Spacer(Modifier.height(18.dp));Text(item.name ?: "Service",fontSize=26.sp,fontWeight=FontWeight.Bold,color=Navy)
        Text(item.description ?: item.shortDescription ?: "Book trusted professionals with ServDeal.",color=Color.Gray)
        Spacer(Modifier.height(12.dp));Text("Starting price: ₹${item.basePrice ?: 0}",fontWeight=FontWeight.Bold,color=Orange)
        Spacer(Modifier.height(22.dp));Text("Booking requires a verified, available provider and your service address. These are validated by the live ServDeal backend.",color=Color.Gray)
        Spacer(Modifier.height(18.dp));Button(onClick=if(canBook) onBook else onLogin,modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text(if(canBook)"Find providers & book" else if(loggedIn)"Customer account required" else "Login to book")}
    }
}

@Composable private fun BookingContent(vm: ServViewModel, onLogin: () -> Unit) {
    val context = LocalContext.current
    val auth = "Bearer ${vm.token ?: ""}"
    val scope = rememberCoroutineScope()
    var refunds by remember { mutableStateOf<List<RefundDto>>(emptyList()) }
    var refundBookingId by remember { mutableStateOf<String?>(null) }
    var refundReason by remember { mutableStateOf("") }
    var refundAmount by remember { mutableStateOf("") }
    var reviewBookingId by remember { mutableStateOf<String?>(null) }
    var reviewRating by remember { mutableIntStateOf(5) }
    var reviewComment by remember { mutableStateOf("") }
    var activeChat by remember { mutableStateOf<ChatDto?>(null) }
    var chatMessage by remember { mutableStateOf("") }
    LaunchedEffect(vm.token) {
        if (!vm.token.isNullOrBlank()) {
            try { refunds = Api.client.getMyRefunds(auth).data ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Could not load refund history" }
        }
    }
    LaunchedEffect(activeChat?._id) {
        val chatId = activeChat?._id ?: return@LaunchedEffect
        while (true) {
            delay(7000)
            try { activeChat = Api.client.getChats(auth).data?.firstOrNull { it._id == chatId } ?: activeChat }
            catch (_: Exception) { }
        }
    }
    var pendingProofBookingId by remember { mutableStateOf<String?>(null) }
    var pendingCompletionOtp by remember { mutableStateOf("") }
    var otpDialogBookingId by remember { mutableStateOf<String?>(null) }
    var otpDialogAction by remember { mutableStateOf("") }
    var otpInput by remember { mutableStateOf("") }
    var pendingGpsBookingId by remember { mutableStateOf<String?>(null) }
    val journeyPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        val id = pendingGpsBookingId
        pendingGpsBookingId = null
        if (grants.values.any { it } && id != null) vm.captureBookingLocation(context, id)
        else vm.message = "Location permission denied."
    }
    LaunchedEffect(vm.userRole, vm.token) {
        if (vm.token != null) {
            while (true) {
                vm.loadBookings()
                delay(20_000)
            }
        }
    }
    LaunchedEffect(vm.userRole, vm.bookings) {
        while (true) {
            if (vm.userRole == "provider") {
                val hasLocationPermission =
                    context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                    context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                if (hasLocationPermission) {
                    vm.bookings.filter { it.status == "on_the_way" }.mapNotNull { it._id }
                        .forEach { vm.captureBookingLocation(context, it) }
                }
            } else if (vm.userRole == "customer") {
                vm.bookings.filter { it.status in listOf("upcoming", "on_the_way", "arrived", "in_progress") }
                    .mapNotNull { it._id }.forEach { vm.loadTracking(it) }
            }
            delay(15_000)
        }
    }
    val proofPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        val bookingId = pendingProofBookingId
        pendingProofBookingId = null
        if (uri != null && bookingId != null) vm.completeWithPhoto(context, bookingId, uri, pendingCompletionOtp)
        pendingCompletionOtp = ""
    }
    if (vm.token == null) {
        EmptyState("Login to view your real bookings.", onRetry = onLogin)
        return
    }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(if (vm.userRole == "provider") "Provider jobs" else "My bookings", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Navy)
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { vm.loadBookings() }) { Text("Refresh", color = Orange) }
        }
        if (vm.bookings.isEmpty()) {
            EmptyState("No bookings found in your account.", onRetry = { vm.loadBookings() })
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(vm.bookings) { booking ->
                    Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(booking.bookingId ?: "ServDeal booking", fontWeight = FontWeight.Bold, color = Navy)
                            Text(booking.status ?: "pending", color = Orange)
                            Text(booking.category ?: booking.service?.name ?: "Home service", color = Color.Gray)
                            if (vm.userRole == "customer" || vm.userRole == "provider") {
                                val chatParticipantId = if (vm.userRole == "customer") booking.provider?.user?._id ?: booking.provider?.user?.id else booking.customer?._id ?: booking.customer?.id
                                if (!booking._id.isNullOrBlank() && !chatParticipantId.isNullOrBlank()) {
                                    TextButton(onClick = { scope.launch {
                                        try {
                                            activeChat = Api.client.getOrCreateChat(auth, mapOf("bookingId" to booking._id, "participantId" to chatParticipantId)).data
                                            chatMessage = ""
                                        } catch (e: Exception) { vm.message = e.message ?: "Could not open booking chat" }
                                    } }) { Text("Chat with ${if (vm.userRole == "customer") "provider" else "customer"}", color = Orange) }
                                }
                            }
                            if (vm.userRole == "customer" && booking.status == "completed" && booking.customerRating == null && !booking._id.isNullOrBlank()) {
                                TextButton(onClick = { reviewBookingId = booking._id; reviewRating = 5; reviewComment = "" }) { Text("Rate this service", color = Orange) }
                            }
                            if (vm.userRole == "customer" && booking.status !in listOf("completed", "paid") && (booking.paymentStatus == "paid" || booking.finalPaymentStatus == "paid") && !booking._id.isNullOrBlank()) {
                                TextButton(onClick = { refundBookingId = booking._id; refundReason = ""; refundAmount = "" }) { Text("Request refund", color = Color(0xFFB42318)) }
                            }
                            if (vm.userRole != "provider" && booking.status in listOf("upcoming", "on_the_way", "arrived", "in_progress")) {
                                val id = booking._id
                                if (id != null) {
                                    TextButton(onClick = { vm.loadTracking(id) }) { Text("Track provider", color = Orange) }
                                    vm.trackingByBooking[id]?.let { tracking ->
                                        Text(
                                            if (tracking.locationFresh) "Provider GPS updated • ETA ${tracking.etaMinutes?.let { "${it} min" } ?: "calculating"}"
                                            else "Waiting for a fresh provider GPS update",
                                            color = Color.Gray,
                                            fontSize = 12.sp
                                        )
                                        Text("Provider: ${tracking.provider?.shopName ?: tracking.provider?.fullName ?: "ServDeal professional"}", color = Navy, fontSize = 12.sp)
                                        val liveLat = (tracking.providerLocation?.get("lat") as? Number)?.toDouble()
                                        val liveLng = (tracking.providerLocation?.get("lng") as? Number)?.toDouble()
                                        val destinationLat = tracking.address?.lat
                                        val destinationLng = tracking.address?.lng
                                        if (tracking.locationFresh && liveLat != null && liveLng != null && destinationLat != null && destinationLng != null) {
                                            TextButton(onClick = {
                                                val mapUrl = "https://www.google.com/maps/dir/?api=1&origin=$liveLat,$liveLng&destination=$destinationLat,$destinationLng&travelmode=driving"
                                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(mapUrl)))
                                            }) { Text("Open live route in Maps", color = Orange) }
                                        }
                                    }
                                }
                            }
                            if (vm.userRole != "provider" && booking.status == "arrived" && booking._id != null) {
                                TextButton(onClick = { booking._id?.let { vm.requestCustomerOtp(it, "start") } }) { Text("Email service-start OTP", color = Orange) }
                            }
                            if (vm.userRole != "provider" && booking.status == "in_progress" && booking._id != null) {
                                TextButton(onClick = { booking._id?.let { vm.requestCustomerOtp(it, "complete") } }) { Text("Email completion OTP", color = Orange) }
                            }
                            if (vm.userRole == "provider") {
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    when (booking.status) {
                                        "pending" -> {
                                            TextButton(onClick = { booking._id?.let { vm.providerAction(it, "accept") } }) { Text("Accept", color = Orange) }
                                            TextButton(onClick = { booking._id?.let { vm.providerAction(it, "reject") } }) { Text("Decline", color = Color.Red) }
                                        }
                                        "upcoming" -> TextButton(onClick = { booking._id?.let { vm.providerAction(it, "start") } }) { Text("On the way", color = Orange) }
                                        "on_the_way" -> {
                                            val id = booking._id
                                            if (id != null) {
                                                TextButton(onClick = {
                                                    val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                                                    val coarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                                                    if (fine || coarse) vm.captureBookingLocation(context, id)
                                                    else { pendingGpsBookingId = id; journeyPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }
                                                }) { Text("Send live GPS", color = Orange) }
                                                TextButton(onClick = { vm.providerAction(id, "arrived") }) { Text("Mark arrived", color = Orange) }
                                            }
                                        }
                                        "arrived" -> TextButton(onClick = { booking._id?.let { otpDialogBookingId = it; otpDialogAction = "work"; otpInput = "" } }) { Text("Enter customer OTP & start work", color = Orange) }
                                        "in_progress" -> {
                                            val id = booking._id
                                            if (id != null) TextButton(onClick = { otpDialogBookingId = id; otpDialogAction = "complete"; otpInput = "" }) {
                                                Text("Enter completion OTP", color = Orange)
                                            }
                                        }
                                        "completed" -> {
                                            val id = booking._id
                                            if (booking.paymentMethod == "cod" && booking.finalPaymentStatus != "paid" && id != null) {
                                                TextButton(onClick = { vm.providerAction(id, "cash") }) { Text("Confirm cash balance received", color = Orange) }
                                            }
                                            if (booking.finalPaymentStatus == "paid") Text("Cash balance received", color = Color(0xFF16834A), fontSize = 12.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                if (refunds.isNotEmpty()) {
                    item { Text("Refund history", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Navy) }
                    items(refunds) { refund ->
                        Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Refund · ${refund.booking?.bookingId ?: refund._id ?: ""}", color = Navy, fontWeight = FontWeight.Bold)
                                Text("₹${"%.2f".format(refund.amount)} · ${refund.status ?: "pending"} · ${refund.refundMethod ?: "wallet"}", color = Orange)
                                Text(refund.reason ?: "", color = Color.Gray, fontSize = 12.sp)
                                Text("Wallet credit is issued only after Admin processes an approved request.", color = Color.Gray, fontSize = 10.sp)
                            }
                        }
                    }
                }
            }
        }
    }
    if (activeChat != null) {
        AlertDialog(
            onDismissRequest = { activeChat = null },
            title = { Text("Booking chat", color = Navy) },
            text = {
                Column(Modifier.fillMaxWidth().heightIn(max = 460.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Booking: ${activeChat?.booking ?: ""}", color = Color.Gray, fontSize = 10.sp)
                    Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        activeChat?.messages.orEmpty().takeLast(60).forEach { msg ->
                            val senderId = msg.sender?.id ?: msg.sender?._id
                            val mine = senderId != null && senderId == vm.userId
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start) {
                                Card(colors = CardDefaults.cardColors(containerColor = if (mine) Color(0xFFFFF0E3) else Color(0xFFF2F4F7))) {
                                    Column(Modifier.widthIn(max = 250.dp).padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text(if (mine) "You" else msg.sender?.name ?: "ServDeal user", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Navy)
                                        Text(msg.text ?: "", color = Navy, fontSize = 13.sp)
                                    }
                                }
                            }
                        }
                    }
                    OutlinedTextField(chatMessage, { chatMessage = it.take(4000) }, label = { Text("Write a message") }, modifier = Modifier.fillMaxWidth(), minLines = 1, maxLines = 3)
                }
            },
            confirmButton = {
                Button(onClick = {
                    val id = activeChat?._id ?: return@Button
                    val textToSend = chatMessage.trim()
                    if (textToSend.isNotEmpty()) scope.launch {
                        try {
                            activeChat = Api.client.sendChatMessage(auth, id, mapOf("text" to textToSend)).data ?: activeChat
                            chatMessage = ""
                        } catch (e: Exception) { vm.message = e.message ?: "Message could not be sent." }
                    }
                }, enabled = chatMessage.trim().isNotEmpty(), colors = ButtonDefaults.buttonColors(containerColor = Orange)) { Text("Send") }
            },
            dismissButton = { TextButton(onClick = { activeChat = null }) { Text("Close") } }
        )
    }
    if (refundBookingId != null) {
        AlertDialog(
            onDismissRequest = { refundBookingId = null },
            title = { Text("Request a refund") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Refund requests are reviewed by ServDeal Admin. Approved refunds are credited to your ServDeal wallet.", color = Color.Gray, fontSize = 12.sp)
                    OutlinedTextField(refundReason, { refundReason = it.take(1000) }, label = { Text("Reason for refund") }, minLines = 3)
                    OutlinedTextField(refundAmount, { refundAmount = it.filter { ch -> ch.isDigit() || ch == '.' }.take(9) }, label = { Text("Amount ₹ (optional; leave blank for remaining eligible amount)") }, singleLine = true)
                }
            },
            confirmButton = {
                Button(onClick = {
                    val id = refundBookingId ?: return@Button
                    scope.launch {
                        try {
                            val body = mutableMapOf<String, Any>("bookingId" to id, "reason" to refundReason.trim())
                            refundAmount.toDoubleOrNull()?.let { body["amount"] = it }
                            Api.client.requestRefund(auth, body)
                            refunds = Api.client.getMyRefunds(auth).data ?: refunds
                            refundBookingId = null
                            vm.message = "Refund request submitted for Admin review."
                        } catch (e: Exception) { vm.message = e.message ?: "Refund request failed." }
                    }
                }, enabled = refundReason.trim().length >= 5) { Text("Submit request") }
            },
            dismissButton = { TextButton(onClick = { refundBookingId = null }) { Text("Cancel") } }
        )
    }
    if (reviewBookingId != null) {
        AlertDialog(
            onDismissRequest = { reviewBookingId = null },
            title = { Text("Rate your service") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Your review helps customers choose trusted professionals.", color = Color.Gray, fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        (1..5).forEach { score -> FilterChip(selected = reviewRating == score, onClick = { reviewRating = score }, label = { Text("$score ★") }) }
                    }
                    OutlinedTextField(reviewComment, { reviewComment = it.take(1000) }, label = { Text("Your review (optional)") }, minLines = 3)
                }
            },
            confirmButton = {
                Button(onClick = {
                    val id = reviewBookingId ?: return@Button
                    scope.launch {
                        try {
                            Api.client.createReview(auth, mapOf("booking" to id, "rating" to reviewRating, "comment" to reviewComment.trim()))
                            vm.loadBookings()
                            reviewBookingId = null
                            vm.message = "Thank you. Your review has been submitted."
                        } catch (e: Exception) { vm.message = e.message ?: "Could not submit review." }
                    }
                }) { Text("Submit review") }
            },
            dismissButton = { TextButton(onClick = { reviewBookingId = null }) { Text("Cancel") } }
        )
    }
    if (otpDialogBookingId != null) {
        AlertDialog(
            onDismissRequest = { otpDialogBookingId = null },
            title = { Text(if (otpDialogAction == "work") "Verify service-start OTP" else "Verify completion OTP") },
            text = {
                OutlinedTextField(
                    value = otpInput,
                    onValueChange = { otpInput = it.filter(Char::isDigit).take(6) },
                    label = { Text("6-digit code from customer's email") },
                    singleLine = true
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        val id = otpDialogBookingId ?: return@Button
                        val otp = otpInput
                        if (otp.length != 6) return@Button
                        otpDialogBookingId = null
                        if (otpDialogAction == "work") vm.providerAction(id, "work", otp)
                        else { pendingProofBookingId = id; pendingCompletionOtp = otp; proofPicker.launch("image/*") }
                    },
                    enabled = otpInput.length == 6,
                    colors = ButtonDefaults.buttonColors(containerColor = Orange)
                ) { Text(if (otpDialogAction == "work") "Verify & start" else "Verify & choose photo") }
            },
            dismissButton = { TextButton(onClick = { otpDialogBookingId = null }) { Text("Cancel") } }
        )
    }
}


@Composable private fun BookingFlowContent(
    vm: ServViewModel,
    service: ServiceItem,
    context: Context,
    onBack: () -> Unit,
    onRequestLocation: () -> Unit
) {
    var date by remember { mutableStateOf(SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(System.currentTimeMillis() + 24 * 60 * 60 * 1000))) }
    var time by remember { mutableStateOf("10:00") }
    var address by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var paymentMethod by remember { mutableStateOf("payu") }
    var selectedProvider by remember { mutableStateOf("") }
    var savedAddresses by remember { mutableStateOf<List<SavedAddress>>(emptyList()) }
    LaunchedEffect(vm.token) {
        if (!vm.token.isNullOrBlank()) {
            try {
                savedAddresses = Api.client.getAddresses("Bearer ${vm.token}").data ?: emptyList()
                savedAddresses.firstOrNull { it.isDefault }?.let { saved ->
                    if (address.isBlank()) address = listOfNotNull(saved.line1, saved.line2).filter { it.isNotBlank() }.joinToString(", ")
                    if (city.isBlank()) city = saved.city.orEmpty()
                }
            } catch (_: Exception) { }
        }
    }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("‹ Back", Modifier.clickable { onBack() }, color = Orange, fontWeight = FontWeight.Bold)
            Text("Book ${service.name ?: "Service"}", fontSize = 23.sp, fontWeight = FontWeight.Bold, color = Navy)
            Text("Verified and online providers within 20 km", color = Color.Gray, fontSize = 13.sp)
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Your live location", color = Navy, fontWeight = FontWeight.Bold)
                    Text(vm.customerLocation?.let { "${"%.5f".format(it.first)}, ${"%.5f".format(it.second)}" } ?: "Location not captured", color = Color.Gray)
                    OutlinedButton(onClick = {
                        val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        val coarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        if (fine || coarse) vm.captureCustomerLocation(context) else onRequestLocation()
                    }, modifier = Modifier.fillMaxWidth()) { Text("Use current GPS location") }
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Schedule & address", color = Navy, fontWeight = FontWeight.Bold)
                    if (savedAddresses.isNotEmpty()) {
                        Text("Choose a saved address", color = Color.Gray, fontSize = 12.sp)
                        savedAddresses.forEach { saved ->
                            FilterChip(
                                selected = address == listOfNotNull(saved.line1, saved.line2).filter { it.isNotBlank() }.joinToString(", "),
                                onClick = { address = listOfNotNull(saved.line1, saved.line2).filter { it.isNotBlank() }.joinToString(", "); city = saved.city.orEmpty() },
                                label = { Text("${saved.label ?: "Address"} · ${saved.city ?: ""}") }
                            )
                        }
                    }
                    OutlinedTextField(date, { date = it }, label = { Text("Date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(time, { time = it }, label = { Text("Time (HH:MM, 24-hour)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(address, { address = it }, label = { Text("House / street / landmark") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(city, { city = it }, label = { Text("City / town") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Button(
                        onClick = { vm.loadNearbyProviders(service.slug ?: "", date, time); selectedProvider = "" },
                        enabled = vm.customerLocation != null && !vm.loading,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Orange)
                    ) { Text("Find nearby providers") }
                }
            }
        }
        if (vm.nearbyProviders.isNotEmpty()) {
            item { Text("Available providers", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Navy) }
            items(vm.nearbyProviders) { provider ->
                val id = provider._id.orEmpty()
                Card(
                    modifier = Modifier.fillMaxWidth().clickable { selectedProvider = id },
                    colors = CardDefaults.cardColors(containerColor = if (selectedProvider == id) Color(0xFFFFF1E5) else Color.White),
                    border = if (selectedProvider == id) androidx.compose.foundation.BorderStroke(1.dp, Orange) else null
                ) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(provider.shopName ?: provider.fullName ?: "Verified provider", fontWeight = FontWeight.Bold, color = Navy)
                        Text("${provider.distance ?: 0.0} km away · ★ ${provider.rating ?: 0.0}", color = Color.Gray, fontSize = 12.sp)
                        provider.pricingQuote?.let { quote ->
                            Text("Service ₹${quote.serviceFee} · Labour ₹${quote.labourCharge} · Travel ₹${quote.travelCharge}", color = Color.Gray, fontSize = 12.sp)
                            Text("Estimated total ₹${quote.estimatedTotal}", color = Orange, fontWeight = FontWeight.Bold)
                        }
                        Text(if (selectedProvider == id) "Selected" else "Tap to select", color = Orange, fontSize = 12.sp)
                    }
                }
            }
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Payment option", fontWeight = FontWeight.Bold, color = Navy)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = paymentMethod == "payu", onClick = { paymentMethod = "payu" })
                            Text("Pay full advance online")
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = paymentMethod == "cod", onClick = { paymentMethod = "cod" })
                            Text("COD for parts (travel + labour advance online)")
                        }
                        Button(
                            onClick = { vm.createCustomerBooking(context, service, selectedProvider, date, time, address, city, paymentMethod) },
                            enabled = selectedProvider.isNotBlank() && address.isNotBlank() && city.isNotBlank() && !vm.loading,
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = Orange)
                        ) { Text(if (vm.loading) "Please wait…" else "Confirm booking & continue to payment") }
                    }
                }
            }
        } else if (vm.customerLocation != null) {
            item { Text("No providers loaded yet. Enter schedule and tap Find nearby providers.", color = Color.Gray, fontSize = 12.sp) }
        }
        if (vm.message.isNotBlank()) item { Text(vm.message, color = Orange, fontSize = 12.sp) }
    }
}

@Composable private fun AccountContent(
    vm: ServViewModel,
    context: Context,
    onLogin: () -> Unit,
    onCaptureLocation: () -> Unit,
    onToggleOnline: () -> Unit
) {
    val scope = rememberCoroutineScope()
    val auth = "Bearer ${vm.token ?: ""}"
    var name by remember { mutableStateOf(vm.userName) }
    var city by remember { mutableStateOf("") }
    var state by remember { mutableStateOf("") }
    var language by remember { mutableStateOf("en") }
    var notificationsEnabled by remember { mutableStateOf(false) }
    var addresses by remember { mutableStateOf<List<SavedAddress>>(emptyList()) }
    var addressLabel by remember { mutableStateOf("Home") }
    var addressLine1 by remember { mutableStateOf("") }
    var addressLine2 by remember { mutableStateOf("") }
    var addressCity by remember { mutableStateOf("") }
    var addressState by remember { mutableStateOf("") }
    var addressPincode by remember { mutableStateOf("") }

    val notificationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        notificationsEnabled = granted
        context.getSharedPreferences("servdeal_app", Context.MODE_PRIVATE).edit().putBoolean("notifications_enabled", granted).apply()
        vm.setNotificationsEnabled(granted)
        vm.message = if (granted) "Native notifications enabled." else "Notifications are disabled. You can enable them in Android Settings."
    }

    LaunchedEffect(vm.token) {
        if (!vm.token.isNullOrBlank()) {
            try {
                val response = Api.client.me(auth)
                val user = response.data ?: response.user
                if (user != null) {
                    name = user.name ?: vm.userName
                    city = user.city.orEmpty()
                    state = user.state.orEmpty()
                    language = user.preferredLanguage ?: "en"
                    val systemGranted = Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
                    notificationsEnabled = user.notificationsEnabled == true && systemGranted
                }
                addresses = Api.client.getAddresses(auth).data ?: emptyList()
            } catch (e: Exception) { vm.message = e.message ?: "Could not load profile settings." }
        } else {
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("My account", fontSize = 23.sp, fontWeight = FontWeight.Bold, color = Navy)
        Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
            Row(Modifier.fillMaxWidth().padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.AccountCircle, null, tint = Orange, modifier = Modifier.size(42.dp))
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(vm.userName, fontWeight = FontWeight.Bold, color = Navy)
                    Text(if (vm.token == null) "Sign in to sync your account" else "Connected · ${vm.userRole}", color = Color.Gray, fontSize = 12.sp)
                }
                if (vm.token == null) Button(onClick = onLogin, colors = ButtonDefaults.buttonColors(containerColor = Orange)) { Text("Login") }
                else TextButton(onClick = { vm.logout(context) }) { Text("Logout", color = Orange) }
            }
        }

        if (vm.token != null) {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Profile details", fontWeight = FontWeight.Bold, color = Navy)
                    OutlinedTextField(name, { name = it }, label = { Text("Full name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(city, { city = it }, label = { Text("City") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(state, { state = it }, label = { Text("State") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Text("App language", color = Navy, fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = language == "en", onClick = { language = "en" }, label = { Text("English") })
                        FilterChip(selected = language == "hi", onClick = { language = "hi" }, label = { Text("हिन्दी") })
                    }
                    Button(
                        onClick = { scope.launch {
                            try {
                                Api.client.updateMe(auth, mapOf("name" to name.trim(), "city" to city.trim(), "state" to state.trim(), "preferredLanguage" to language))
                                vm.updateDisplayName(name.trim())
                                vm.message = "Profile settings saved."
                            } catch (e: Exception) { vm.message = e.message ?: "Could not save profile." }
                        } },
                        enabled = name.isNotBlank() && !vm.loading,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Orange)
                    ) { Text("Save profile") }
                }
            }

            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                    Text("Saved addresses", fontWeight = FontWeight.Bold, color = Navy)
                    addresses.forEach { address ->
                        Card(colors = CardDefaults.cardColors(containerColor = Canvas)) {
                            Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(address.label ?: "Address", color = Navy, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                    if (address.isDefault) Text("DEFAULT", color = Color(0xFF16834A), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                }
                                Text(listOfNotNull(address.line1, address.line2, address.city, address.state, address.pincode).filter { it.isNotBlank() }.joinToString(", "), color = Color.Gray, fontSize = 12.sp)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (!address.isDefault && !address._id.isNullOrBlank()) TextButton(onClick = { scope.launch { try { addresses = Api.client.setDefaultAddress(auth, address._id).data ?: addresses } catch (e: Exception) { vm.message = e.message ?: "Could not set default address" } } }) { Text("Set default", color = Orange) }
                                    if (!address._id.isNullOrBlank()) TextButton(onClick = { scope.launch { try { addresses = Api.client.deleteAddress(auth, address._id).data ?: addresses } catch (e: Exception) { vm.message = e.message ?: "Could not delete address" } } }) { Text("Delete", color = Color(0xFFB42318)) }
                                }
                            }
                        }
                    }
                    Text("Add a new address", color = Navy, fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("Home", "Work", "Other").forEach { label -> FilterChip(selected = addressLabel == label, onClick = { addressLabel = label }, label = { Text(label) }) }
                    }
                    OutlinedTextField(addressLine1, { addressLine1 = it }, label = { Text("House / street / area") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(addressLine2, { addressLine2 = it }, label = { Text("Landmark (optional)") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(addressCity, { addressCity = it }, label = { Text("City") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(addressState, { addressState = it }, label = { Text("State") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(addressPincode, { addressPincode = it.filter(Char::isDigit).take(6) }, label = { Text("6-digit PIN code") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedButton(onClick = onCaptureLocation, modifier = Modifier.fillMaxWidth()) { Text(if (vm.customerLocation == null) "Add current GPS location (optional)" else "GPS location captured") }
                    Button(
                        onClick = { scope.launch {
                            try {
                                val body = mutableMapOf<String, Any>(
                                    "label" to addressLabel, "line1" to addressLine1.trim(), "line2" to addressLine2.trim(),
                                    "city" to addressCity.trim(), "state" to addressState.trim(), "pincode" to addressPincode.trim(),
                                    "isDefault" to addresses.isEmpty()
                                )
                                vm.customerLocation?.let { body["lat"] = it.first; body["lng"] = it.second }
                                addresses = Api.client.addAddress(auth, body).data ?: addresses
                                addressLine1 = ""; addressLine2 = ""; addressCity = ""; addressState = ""; addressPincode = ""
                                vm.message = "Address saved."
                            } catch (e: Exception) { vm.message = e.message ?: "Could not save address." }
                        } },
                        enabled = addressLine1.isNotBlank() && addressCity.isNotBlank() && addressState.isNotBlank() && addressPincode.length == 6,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Orange)
                    ) { Text("Save address") }
                }
            }

            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Notifications", fontWeight = FontWeight.Bold, color = Navy)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Booking and account alerts", color = Navy)
                            Text("Native Android notifications and background sync", color = Color.Gray, fontSize = 11.sp)
                        }
                        Switch(checked = notificationsEnabled, onCheckedChange = { enabled ->
                            if (!enabled) {
                                notificationsEnabled = false
                                context.getSharedPreferences("servdeal_app", Context.MODE_PRIVATE).edit().putBoolean("notifications_enabled", false).apply()
                                vm.setNotificationsEnabled(false)
                            } else if (Build.VERSION.SDK_INT >= 33) {
                                notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                            } else {
                                notificationsEnabled = true
                                context.getSharedPreferences("servdeal_app", Context.MODE_PRIVATE).edit().putBoolean("notifications_enabled", true).apply()
                                vm.setNotificationsEnabled(true)
                            }
                        })
                    }
                }
            }
        }

        if (vm.token != null && vm.userRole == "provider") {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Provider availability", fontWeight = FontWeight.Bold, color = Navy)
                    Text("Verification: ${vm.providerProfile?.verificationStatus ?: "Loading"}", color = Color.Gray, fontSize = 13.sp)
                    Text(if (vm.providerProfile?.isOnline == true) "Status: Online" else "Status: Offline", color = if (vm.providerProfile?.isOnline == true) Color(0xFF16834A) else Color.Gray, fontWeight = FontWeight.SemiBold)
                    OutlinedButton(onClick = onCaptureLocation, modifier = Modifier.fillMaxWidth()) { Text("Capture & update GPS location") }
                    Button(onClick = onToggleOnline, enabled = vm.providerProfile?.verificationStatus == "verified" && !vm.loading, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = if (vm.providerProfile?.isOnline == true) Navy else Orange)) {
                        Text(if (vm.providerProfile?.isOnline == true) "Go offline" else "Go online")
                    }
                    Text("A verified profile and a fresh GPS location are required to go online.", color = Color.Gray, fontSize = 11.sp)
                }
            }
        }
        if (vm.message.isNotBlank()) Text(vm.message, color = Orange, fontSize = 12.sp)
        Text("ServDeal · Securely connected to your existing account", color = Color.Gray, fontSize = 12.sp)
    }
}

@Composable private fun EmptyState(text:String,onRetry:()->Unit) { Column(Modifier.fillMaxWidth().padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally){Icon(Icons.Default.CloudOff,null,tint=Color.Gray,modifier=Modifier.size(34.dp));Spacer(Modifier.height(10.dp));Text(text,color=Color.Gray);TextButton(onClick=onRetry){Text("Try again",color=Orange)}} }

@OptIn(ExperimentalMaterial3Api::class)
@Composable private fun LoginDialog(
    onDismiss: () -> Unit,
    onPasswordLogin: (String, String) -> Unit,
    onSendEmailOtp: (String) -> Unit,
    onVerifyEmailOtp: (String, String) -> Unit,
    onRegister: (String, String, String, String, String) -> Unit,
    onForgotPassword: (String) -> Unit,
    onResetPassword: (String, String, String) -> Unit,
    loading: Boolean,
    message: String,
    emailOtpReady: Boolean
) {
    var tab by remember { mutableIntStateOf(0) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var otp by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("customer") }
    var resetOtp by remember { mutableStateOf("") }
    var resetPassword by remember { mutableStateOf("") }
    var resetOtpSent by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Sign in to ServDeal", color = Navy, fontWeight = FontWeight.Bold) },
        text = {
            Column(
                Modifier.fillMaxWidth().heightIn(max = 520.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                ScrollableTabRow(selectedTabIndex = tab, edgePadding = 0.dp) {
                    listOf("Password", "Email OTP", "Register", "Reset").forEachIndexed { index, label ->
                        Tab(selected = tab == index, onClick = { tab = index }, text = { Text(label, fontSize = 11.sp) })
                    }
                }
                when (tab) {
                    0 -> {
                        OutlinedTextField(email, { email = it }, label = { Text("Email address") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(password, { password = it }, label = { Text("Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                        Button(onClick = { onPasswordLogin(email.trim(), password) }, enabled = email.isNotBlank() && password.isNotBlank() && !loading, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Orange)) { Text("Login") }
                    }
                    1 -> {
                        OutlinedTextField(email, { email = it; otp = "" }, label = { Text("Registered email address") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedButton(onClick = { onSendEmailOtp(email) }, enabled = email.contains("@") && !loading, modifier = Modifier.fillMaxWidth()) { Text("Send email OTP") }
                        if (emailOtpReady) {
                            OutlinedTextField(otp, { otp = it.filter(Char::isDigit).take(6) }, label = { Text("6-digit OTP") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            Button(onClick = { onVerifyEmailOtp(email.trim(), otp) }, enabled = otp.length == 6 && !loading, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Orange)) { Text("Verify and continue") }
                        }
                    }
                    2 -> {
                        OutlinedTextField(name, { name = it }, label = { Text("Full name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(email, { email = it }, label = { Text("Email address") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(phone, { phone = it.filter(Char::isDigit).take(10) }, label = { Text("10-digit mobile number") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(password, { password = it }, label = { Text("Password (8+ characters)") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                        Text("Account type", color = Navy, fontWeight = FontWeight.SemiBold)
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            listOf("customer", "provider", "worker", "employer").chunked(2).forEach { row ->
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    row.forEach { value -> FilterChip(selected = role == value, onClick = { role = value }, label = { Text(value.replaceFirstChar { it.uppercase() }) }) }
                                }
                            }
                        }
                        Button(onClick = { onRegister(name, email, phone, password, role) }, enabled = name.isNotBlank() && email.contains("@") && phone.length == 10 && password.length >= 8 && !loading, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Orange)) { Text("Create account") }
                    }
                    else -> {
                        OutlinedTextField(email, { email = it; resetOtpSent = false }, label = { Text("Registered email address") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedButton(onClick = { onForgotPassword(email); resetOtpSent = true }, enabled = email.contains("@") && !loading, modifier = Modifier.fillMaxWidth()) { Text("Send password reset OTP") }
                        if (resetOtpSent) {
                            OutlinedTextField(resetOtp, { resetOtp = it.filter(Char::isDigit).take(6) }, label = { Text("6-digit reset OTP") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            OutlinedTextField(resetPassword, { resetPassword = it }, label = { Text("New password (8+ characters)") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                            Button(onClick = { onResetPassword(email, resetOtp, resetPassword) }, enabled = resetOtp.length == 6 && resetPassword.length >= 8 && !loading, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Orange)) { Text("Update password") }
                        }
                    }
                }
                if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = Orange)
                if (message.isNotBlank()) Text(message, color = Orange, fontSize = 12.sp)
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}


@Composable private fun OnboardingContent(
    onEnableNotifications: () -> Unit,
    onFinish: () -> Unit
) {
    Column(
        Modifier.fillMaxSize().background(Color.White).verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 28.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        Spacer(Modifier.height(10.dp))
        Image(painterResource(R.drawable.servdeal_icon), contentDescription = "ServDeal logo", modifier = Modifier.size(76.dp))
        Text("ServDeal में आपका स्वागत है · Welcome to ServDeal", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = Navy)
        Text("Fixing Problems, Delivering Trust", fontSize = 14.sp, color = Orange, fontWeight = FontWeight.SemiBold)
        Text("ऐप चलाने का आसान तरीका · Quick start guide", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Navy)
        listOf(
            Triple("1. सेवाएँ देखें · Explore services", "लाइव सर्विस कैटलॉग से सेवा चुनें और उसकी जानकारी व शुरुआती कीमत देखें. Browse the catalogue and compare details.", Icons.Default.Search),
            Triple("2. आसानी से बुक करें · Book a service", "लॉगिन करें, पूछे जाने पर लोकेशन दें, तारीख और पता चुनें और नज़दीकी verified provider चुनें. Choose a verified nearby provider.", Icons.Default.LocationOn),
            Triple("3. बुकिंग ट्रैक करें · Track bookings", "Bookings में provider की स्थिति, OTP, payment और service completion देखें. Follow arrival and payment updates.", Icons.Default.CalendarMonth),
            Triple("4. अकाउंट संभालें · Manage account", "Wallet, notifications और account details देखें. Providers अपनी availability और booking requests संभाल सकते हैं.", Icons.Default.AccountCircle)
        ).forEach { item ->
            Card(colors = CardDefaults.cardColors(containerColor = Canvas), shape = RoundedCornerShape(16.dp)) {
                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.Top) {
                    Icon(item.third, contentDescription = null, tint = Orange, modifier = Modifier.size(25.dp))
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text(item.first, fontWeight = FontWeight.Bold, color = Navy)
                        Text(item.second, color = Color.Gray, fontSize = 12.sp, lineHeight = 18.sp)
                    }
                }
            }
        }
        Text("जरूरी अनुमति ही माँगी जाती है. Location का उपयोग नज़दीकी provider खोजने और booking के लिए होता है. Permissions are requested only when needed.", color = Color.Gray, fontSize = 12.sp)
        OutlinedButton(onClick = onEnableNotifications, modifier = Modifier.fillMaxWidth()) {
            Icon(Icons.Default.NotificationsActive, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("सूचनाएँ चालू करें · Enable notifications")
        }
        Button(onClick = onFinish, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = Orange)) {
            Text("शुरू करें · Get started")
        }
    }
}

@Composable private fun NotificationCenterContent(
    vm: ServViewModel,
    onBack: () -> Unit,
    onMarkRead: () -> Unit,
    onRefresh: () -> Unit
) {
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("‹ Back", Modifier.clickable { onBack() }, color = Orange, fontWeight = FontWeight.Bold)
            Spacer(Modifier.weight(1f))
            TextButton(onClick = onRefresh) { Text("Refresh", color = Orange) }
            TextButton(onClick = onMarkRead) { Text("Mark all read", color = Orange) }
        }
        Text("Notifications", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = Navy)
        Text("Booking, payment and account updates from ServDeal", color = Color.Gray, fontSize = 12.sp)
        Spacer(Modifier.height(12.dp))
        if (vm.notifications.isEmpty()) {
            EmptyState("No notifications yet. New updates will appear here.", onRetry = onRefresh)
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(vm.notifications) { notification ->
                    Card(colors = CardDefaults.cardColors(containerColor = if (notification.isRead) Color.White else Color(0xFFFFF4EA))) {
                        Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.Top) {
                            Icon(
                                when (notification.type) {
                                    "payment" -> Icons.Default.AccountBalanceWallet
                                    "booking" -> Icons.Default.EventAvailable
                                    else -> Icons.Default.Notifications
                                },
                                contentDescription = null,
                                tint = Orange
                            )
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(notification.title ?: "ServDeal update", fontWeight = FontWeight.Bold, color = Navy)
                                Text(notification.message ?: "", color = Color.Gray, fontSize = 13.sp)
                                Text(notification.createdAt?.take(16)?.replace("T", " ") ?: "", color = Color.Gray, fontSize = 10.sp)
                            }
                            if (!notification.isRead) {
                                Box(Modifier.size(8.dp).background(Orange, CircleShape))
                            }
                        }
                    }
                }
            }
        }
        if (vm.message.isNotBlank()) Text(vm.message, color = Orange, fontSize = 12.sp)
    }
}

@Composable private fun WalletContent(
    vm: ServViewModel,
    onRefresh: () -> Unit,
    onTopUp: (String) -> Unit
) {
    var amount by remember { mutableStateOf("500") }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("My wallet", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = Navy)
                Spacer(Modifier.weight(1f))
                TextButton(onClick = onRefresh) { Text("Refresh", color = Orange) }
            }
            Card(colors = CardDefaults.cardColors(containerColor = Navy), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("AVAILABLE BALANCE", color = Color.White.copy(alpha = .7f), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Text("₹${"%.2f".format(vm.wallet?.balance ?: 0.0)}", color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.ExtraBold)
                    Text("Pending: ₹${"%.2f".format(vm.wallet?.pendingBalance ?: 0.0)}", color = Color.White.copy(alpha = .8f), fontSize = 12.sp)
                }
            }
        }
        if (vm.userRole == "customer") {
            item {
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Add money securely", fontWeight = FontWeight.Bold, color = Navy)
                        OutlinedTextField(
                            value = amount,
                            onValueChange = { amount = it.filter { ch -> ch.isDigit() || ch == '.' }.take(9) },
                            label = { Text("Amount (₹)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = { onTopUp(amount) },
                            enabled = !vm.loading && (amount.toDoubleOrNull()?.let { it >= 1.0 && it <= 100000.0 } == true),
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = Orange)
                        ) { Text(if (vm.loading) "Please wait…" else "Continue to secure PayU") }
                        Text("Wallet credits are added only after the verified PayU callback.", color = Color.Gray, fontSize = 11.sp)
                    }
                }
            }
        }
        item { Text("Recent transactions", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Navy) }
        if (vm.walletTransactions.isEmpty()) {
            item { Text("No wallet transactions yet.", color = Color.Gray, fontSize = 13.sp) }
        } else {
            items(vm.walletTransactions) { txn ->
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(txn.description ?: txn.type ?: "Wallet transaction", color = Navy, fontWeight = FontWeight.SemiBold)
                            Text("${txn.transactionId ?: txn.createdAt?.take(10) ?: ""} · ${txn.status ?: "pending"}", color = Color.Gray, fontSize = 11.sp)
                        }
                        Text(
                            "${if (txn.type == "debit" || txn.type == "payout") "−" else "+"}₹${"%.2f".format(txn.amount)}",
                            color = if (txn.type == "debit" || txn.type == "payout") Color(0xFFB42318) else Color(0xFF16834A),
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
        if (vm.message.isNotBlank()) item { Text(vm.message, color = Orange, fontSize = 12.sp) }
    }
}
