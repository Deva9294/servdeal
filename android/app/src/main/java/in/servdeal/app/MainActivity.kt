package com.servdeal.app

import android.os.Bundle
import android.app.Activity
import android.content.Intent
import android.os.Build
import android.webkit.WebView
import android.net.Uri
import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import android.app.Application
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import com.payu.base.models.PayUPaymentParams
import com.payu.checkoutpro.PayUCheckoutPro
import com.payu.checkoutpro.utils.PayUCheckoutProConstants
import com.payu.ui.model.listeners.PayUCheckoutProListener
import com.payu.ui.model.listeners.PayUHashGenerationListener
import com.payu.base.models.ErrorResponse
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody

private val Orange = Color(0xFFFF7A00)
private val Navy = Color(0xFF10264A)
private val Canvas = Color(0xFFF6F7F9)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(246,247,249)
        window.navigationBarColor = android.graphics.Color.WHITE
        setContent { MaterialTheme(colorScheme = lightColorScheme(primary=Orange, secondary=Navy, background=Canvas)) { ServDealApp() } }
    }
}

class ServViewModel(application: Application) : AndroidViewModel(application) {
    private val sessionStore = SessionStore(application)
    var services by mutableStateOf<List<ServiceItem>>(emptyList()); private set
    var bookings by mutableStateOf<List<BookingItem>>(emptyList()); private set
    var token by mutableStateOf<String?>(null); private set
    var userRole by mutableStateOf("customer"); private set
    var providerBookings by mutableStateOf<List<BookingItem>>(emptyList()); private set
    var nearbyProviders by mutableStateOf<List<NearbyProvider>>(emptyList()); private set
    var selectedProviderId by mutableStateOf(""); private set
    var trackingBookingId by mutableStateOf(""); private set
    var trackingDetails by mutableStateOf<Map<String, Any>?>(null); private set
    var userName by mutableStateOf("Guest"); private set
    var loading by mutableStateOf(false); private set
    var message by mutableStateOf("")
    var pendingPayuOrder by mutableStateOf<Map<String, Any>?>(null); private set
    var pendingPayuPaymentId by mutableStateOf<String?>(null); private set
    var payuAwaitingGatewayResult by mutableStateOf(false); private set
    init {
        restoreSession()
        loadServices()
    }
    private fun restoreSession() {
        val saved = sessionStore.readAccessToken() ?: return
        viewModelScope.launch {
            loading = true
            try {
                val response = Api.client.me("Bearer $saved")
                val currentUser = response.user ?: throw IllegalStateException("Session response did not contain a user")
                token = saved
                userRole = currentUser.role ?: "customer"
                userName = currentUser.name ?: "ServDeal User"
                message = ""
                if (userRole == "provider") loadProviderBookings() else loadBookings()
            } catch (_: Exception) {
                sessionStore.clear()
                token = null
                userName = "Guest"
            } finally { loading = false }
        }
    }
    fun loadServices() { viewModelScope.launch { loading=true; try { services=Api.client.services().data ?: emptyList(); message="" } catch(e:Exception){ message=e.message ?: "Unable to connect to ServDeal"; } finally { loading=false } } }
    fun login(email:String,password:String) { viewModelScope.launch { loading=true; try { val r=Api.client.login(mapOf("email" to email,"password" to password)); val accessToken = r.token ?: throw IllegalStateException(r.message ?: "Login response did not contain an access token"); sessionStore.saveAccessToken(accessToken); token=accessToken; userRole=r.user?.role ?: "customer"; userName=r.user?.name ?: "ServDeal User"; if(userRole=="provider") loadProviderBookings() else loadBookings(); message="Login successful" } catch(e:Exception){ message=e.message ?: "Login failed" } finally { loading=false } } }
    fun loadBookings() { viewModelScope.launch { try { bookings=Api.client.myBookings("Bearer ${token ?: ""}").data ?: emptyList() } catch(e:Exception){ message=e.message ?: "Could not load bookings" } } }
    fun loadProviderBookings() { viewModelScope.launch { try { providerBookings=Api.client.providerBookings("Bearer ${token ?: ""}").data ?: emptyList(); message="" } catch(e:Exception){ message=e.message ?: "Could not load provider bookings" } } }
    fun findNearby(service:ServiceItem, lat:String, lng:String, scheduledAt:String, timeSlot:String) { viewModelScope.launch {
        loading = true
        try {
            val latitude = lat.toDoubleOrNull() ?: throw IllegalArgumentException("Enter a valid latitude.")
            val longitude = lng.toDoubleOrNull() ?: throw IllegalArgumentException("Enter a valid longitude.")
            if (latitude !in -90.0..90.0 || longitude !in -180.0..180.0) throw IllegalArgumentException("Coordinates are outside valid range.")
            nearbyProviders = Api.client.nearbyProviders(latitude, longitude, service.slug, scheduledAt, timeSlot).data ?: emptyList()
            selectedProviderId = nearbyProviders.firstOrNull()?._id.orEmpty()
            message = if (nearbyProviders.isEmpty()) "No verified online provider is available within 20 km for this time." else "Found ${nearbyProviders.size} eligible provider(s)."
        } catch(e:Exception) { nearbyProviders = emptyList(); selectedProviderId = ""; message = e.message ?: "Nearby search failed." }
        finally { loading = false }
    } }
    fun createCustomerBooking(service:ServiceItem, providerId:String, addressLine:String, city:String, pincode:String, lat:String, lng:String, scheduledAt:String, timeSlot:String, paymentMethod:String) { viewModelScope.launch {
        val auth = "Bearer ${token ?: ""}"
        loading = true
        try {
            val latitude = lat.toDoubleOrNull() ?: throw IllegalArgumentException("Enter a valid latitude.")
            val longitude = lng.toDoubleOrNull() ?: throw IllegalArgumentException("Enter a valid longitude.")
            if (providerId.isBlank()) throw IllegalArgumentException("Select an available provider.")
            if (addressLine.isBlank()) throw IllegalArgumentException("Enter the service address.")
            val response = Api.client.createBooking(auth, mapOf(
                "serviceId" to (service._id ?: service.slug.orEmpty()),
                "providerId" to providerId,
                "scheduledAt" to scheduledAt,
                "timeSlot" to timeSlot,
                "paymentMethod" to paymentMethod,
                "address" to mapOf("line1" to addressLine, "city" to city, "state" to "Madhya Pradesh", "pincode" to pincode, "lat" to latitude, "lng" to longitude)
            ))
            if (response.requiresPayment) {
                pendingPayuOrder = response.payu
                pendingPayuPaymentId = response.paymentId ?: response.payu?.get("udf3")?.toString()
                payuAwaitingGatewayResult = false
                message = "Booking draft created. Wallet ₹${response.walletPaidAmount ?: 0.0} • Online due ₹${response.onlinePaidAmount ?: 0.0}. Continue to secure PayU checkout."
                loadBookings()
            } else {
                message = "Booking ${response.data?.bookingId ?: ""} created successfully."
                loadBookings()
            }
        } catch(e:Exception) { message = e.message ?: "Booking could not be created." }
        finally { loading = false }
    } }
    fun startPendingPayuCheckout(activity: Activity) {
        if (payuAwaitingGatewayResult) { message = "PayU is still confirming the previous attempt. Check payment status before retrying."; return }
        val order = pendingPayuOrder ?: run { message = "No pending PayU order is available."; return }
        val paymentId = pendingPayuPaymentId ?: run { message = "Payment reference is missing. Refresh the booking."; return }
        val key = order["key"]?.toString().orEmpty()
        val txnId = order["txnid"]?.toString().orEmpty()
        val amount = order["amount"]?.toString().orEmpty()
        val productInfo = order["productinfo"]?.toString().orEmpty()
        val firstName = order["firstname"]?.toString().orEmpty().ifBlank { userName }
        val email = order["email"]?.toString().orEmpty()
        val phone = order["phone"]?.toString().orEmpty()
        val surl = order["surl"]?.toString().orEmpty()
        val furl = order["furl"]?.toString().orEmpty()
        val action = order["action"]?.toString().orEmpty()
        val vasHash = order["vasForMobileSdkHash"]?.toString().orEmpty()
        val paymentDetailsHash = order["paymentRelatedDetailsHash"]?.toString().orEmpty()
        if (key.isBlank() || txnId.isBlank() || amount.isBlank() || productInfo.isBlank() || email.isBlank() || phone.isBlank() || surl.isBlank() || furl.isBlank() || vasHash.isBlank() || paymentDetailsHash.isBlank()) {
            message = "PayU order is incomplete. Check your account email and mobile number, then retry."
            return
        }
        if (!txnId.matches(Regex("[A-Za-z0-9]{1,25}"))) {
            message = "PayU transaction reference is invalid. Create a fresh booking payment."
            return
        }
        val additionalParams = HashMap<String, Any?>()
        additionalParams[PayUCheckoutProConstants.CP_VAS_FOR_MOBILE_SDK] = vasHash
        additionalParams[PayUCheckoutProConstants.CP_PAYMENT_RELATED_DETAILS_FOR_MOBILE_SDK] = paymentDetailsHash
        additionalParams[PayUCheckoutProConstants.CP_UDF1] = order["udf1"]?.toString().orEmpty()
        additionalParams[PayUCheckoutProConstants.CP_UDF2] = order["udf2"]?.toString().orEmpty()
        additionalParams[PayUCheckoutProConstants.CP_UDF3] = order["udf3"]?.toString().orEmpty()
        additionalParams[PayUCheckoutProConstants.CP_UDF4] = order["udf4"]?.toString().orEmpty()
        additionalParams[PayUCheckoutProConstants.CP_UDF5] = order["udf5"]?.toString().orEmpty()
        val params = PayUPaymentParams.Builder()
            .setAmount(amount)
            .setIsProduction(!action.contains("test.payu.in", ignoreCase = true))
            .setKey(key)
            .setProductInfo(productInfo)
            .setPhone(phone)
            .setTransactionId(txnId)
            .setFirstName(firstName)
            .setEmail(email)
            .setSurl(surl)
            .setFurl(furl)
            .setUserCredential("$key:$email")
            .setAdditionalParams(additionalParams)
            .build()

        message = "Opening secure PayU checkout…"
        PayUCheckoutPro.open(activity, params, object : PayUCheckoutProListener {
            override fun onPaymentSuccess(response: Any) {
                verifyPayuSdkResponse(response, paymentId)
            }

            override fun onPaymentFailure(response: Any) {
                verifyPayuSdkResponse(response, paymentId)
            }

            override fun onPaymentCancel(isTxnInitiated: Boolean) {
                payuAwaitingGatewayResult = isTxnInitiated
                message = if (isTxnInitiated) {
                    "Payment was interrupted after transaction initiation. Do not pay again yet; check the server status before retrying."
                } else {
                    "Payment cancelled before transaction initiation. You can retry the pending checkout."
                }
                loadBookings()
            }

            override fun onError(errorResponse: ErrorResponse) {
                message = errorResponse.errorMessage?.takeIf { it.isNotBlank() } ?: "PayU checkout could not be opened."
            }

            override fun setWebViewProperties(webView: WebView?, bank: Any?) {
                // Keep PayU's secure default WebView configuration.
            }

            override fun generateHash(valueMap: HashMap<String, String?>, hashGenerationListener: PayUHashGenerationListener) {
                val hashName = valueMap[PayUCheckoutProConstants.CP_HASH_NAME]
                val hashString = valueMap[PayUCheckoutProConstants.CP_HASH_STRING]
                val hashType = valueMap[PayUCheckoutProConstants.CP_HASH_TYPE] ?: "V1"
                val postSalt = valueMap[PayUCheckoutProConstants.CP_POST_SALT] ?: ""
                if (hashName.isNullOrBlank() || hashString.isNullOrBlank()) {
                    message = "PayU requested an invalid security hash."
                    hashGenerationListener.onHashGenerated(HashMap<String, String?>())
                    return
                }
                viewModelScope.launch {
                    try {
                        val result = Api.client.generatePayuCheckoutProHash(
                            "Bearer ${token ?: ""}",
                            mapOf(
                                "paymentId" to paymentId,
                                "hashName" to hashName,
                                "hashString" to hashString,
                                "hashType" to hashType,
                                "postSalt" to postSalt
                            )
                        )
                        val generated = result.hash ?: throw IllegalStateException(result.message ?: "Server did not return the PayU hash.")
                        val responseMap = HashMap<String, String?>()
                        responseMap[hashName] = generated
                        hashGenerationListener.onHashGenerated(responseMap)
                    } catch (error: Exception) {
                        message = error.message ?: "Unable to generate secure PayU hash."
                        hashGenerationListener.onHashGenerated(HashMap<String, String?>())
                    }
                }
            }
        })
    }

    private fun verifyPayuSdkResponse(response: Any, paymentId: String) {
        val responseMap = response as? Map<*, *>
        val raw = responseMap?.get(PayUCheckoutProConstants.CP_PAYU_RESPONSE)
        val payload: Map<String, Any> = try {
            when (raw) {
                is String -> {
                    val type = object : TypeToken<Map<String, Any>>() {}.type
                    val parsed: Map<String, Any> = Gson().fromJson(raw, type)
                    val nested = parsed["result"] as? Map<*, *>
                    if (nested != null) nested.entries.associate { it.key.toString() to (it.value ?: "") }
                    else parsed
                }
                is Map<*, *> -> raw.entries.associate { it.key.toString() to (it.value ?: "") }
                else -> emptyMap()
            }
        } catch (_: Exception) {
            emptyMap()
        }
        if (payload.isEmpty()) {
            payuAwaitingGatewayResult = true
            message = "PayU did not return a signed payment response. Payment is not marked successful; check server status before retrying."
            loadBookings()
            return
        }
        viewModelScope.launch {
            try {
                val verified = Api.client.verifyPayuPayment("Bearer ${token ?: ""}", payload)
                if (verified.success) {
                    message = "Payment response verified by ServDeal server."
                    pendingPayuOrder = null
                    pendingPayuPaymentId = null
                    payuAwaitingGatewayResult = false
                } else {
                    val paymentStatus = verified.payment?.get("status")?.toString() ?: verified.status
                    if (paymentStatus == "failed") {
                        pendingPayuOrder = null
                        pendingPayuPaymentId = null
                        payuAwaitingGatewayResult = false
                        message = "PayU confirmed failure. The booking wallet contribution is being reversed; refresh your bookings."
                    } else {
                        payuAwaitingGatewayResult = true
                        message = "PayU has not confirmed a final result. Do not retry payment yet; check status again shortly."
                    }
                }
                loadBookings()
            } catch (error: Exception) {
                payuAwaitingGatewayResult = true
                message = error.message ?: "Server could not verify the PayU response. Payment remains unconfirmed; do not retry yet."
                loadBookings()
            }
        }
    }

    fun checkPendingPayuStatus() {
        val paymentId = pendingPayuPaymentId ?: run { message = "No pending payment reference is available."; return }
        viewModelScope.launch {
            try {
                val status = Api.client.paymentStatus("Bearer ${token ?: ""}", paymentId).data?.get("status")?.toString()
                when (status) {
                    "paid" -> {
                        pendingPayuOrder = null
                        pendingPayuPaymentId = null
                        payuAwaitingGatewayResult = false
                        message = "Payment is confirmed by the server."
                    }
                    "failed" -> {
                        pendingPayuOrder = null
                        pendingPayuPaymentId = null
                        payuAwaitingGatewayResult = false
                        message = "Payment failed. Any booking wallet debit is being reversed."
                    }
                    else -> {
                        payuAwaitingGatewayResult = true
                        message = "Gateway result is still pending. Do not make another payment yet."
                    }
                }
                loadBookings()
            } catch (error: Exception) {
                message = error.message ?: "Unable to read payment status."
            }
        }
    }

    fun selectProvider(id:String) { selectedProviderId = id }
    fun loadTracking(id:String) { viewModelScope.launch { if (id.isBlank()) return@launch; try { trackingDetails = Api.client.bookingTracking("Bearer ${token ?: ""}", id).data; trackingBookingId = id; message = "" } catch(e:Exception) { message = e.message ?: "Tracking is not available." } } }
    fun requestCustomerOtp(id:String, completion:Boolean) { viewModelScope.launch { try { val auth = "Bearer ${token ?: ""}"; val response = if (completion) Api.client.requestCompletionOtp(auth,id) else Api.client.requestStartOtp(auth,id); message = response.message ?: if (completion) "Completion OTP sent." else "Start OTP sent." } catch(e:Exception) { message = e.message ?: "Unable to send booking OTP." } } }
    fun providerAction(id:String, action:String, otp:String="") { viewModelScope.launch {
        val auth = "Bearer ${token ?: ""}"
        try {
            when(action) {
                "accept" -> Api.client.acceptBooking(auth,id)
                "reject" -> Api.client.rejectBooking(auth,id)
                "start" -> Api.client.startBooking(auth,id)
                "arrived" -> Api.client.markArrived(auth,id)
                "work" -> Api.client.startWork(auth,id,mapOf("otp" to otp))
            }
            message = "Booking updated successfully"
            loadProviderBookings()
        } catch(e:Exception) { message = e.message ?: "Booking action failed" }
    } }
    fun publishProviderLocation(id:String, lat:Double, lng:Double) { viewModelScope.launch {
        try { Api.client.updateBookingLocation("Bearer ${token ?: ""}", id, mapOf("lat" to lat, "lng" to lng)) }
        catch(e:Exception) { message = e.message ?: "Live location update failed." }
    } }
    fun uploadWorkPhoto(id:String, uri:Uri) { viewModelScope.launch {
        loading = true
        try {
            val resolver = getApplication<Application>().contentResolver
            val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: throw IllegalStateException("Could not read selected photo.")
            if (bytes.isEmpty() || bytes.size > 8 * 1024 * 1024) throw IllegalArgumentException("Choose a photo smaller than 8 MB.")
            val mime = resolver.getType(uri) ?: "image/jpeg"
            if (mime !in listOf("image/jpeg", "image/png", "image/webp")) throw IllegalArgumentException("Only JPG, PNG or WEBP photos are supported.")
            val part = MultipartBody.Part.createFormData("photo", "work-proof-${System.currentTimeMillis()}", bytes.toRequestBody(mime.toMediaTypeOrNull()))
            Api.client.uploadWorkPhoto("Bearer ${token ?: ""}", id, part)
            message = "Work proof photo uploaded."
            loadProviderBookings()
        } catch(e:Exception) { message = e.message ?: "Work photo upload failed." }
        finally { loading = false }
    } }
    fun completeProviderJob(id:String, otp:String) { viewModelScope.launch {
        loading = true
        try {
            Api.client.completeBooking("Bearer ${token ?: ""}", id, mapOf("otp" to otp))
            message = "Job completed successfully."
            loadProviderBookings()
        } catch(e:Exception) { message = e.message ?: "Job completion failed. Check photo and customer OTP." }
        finally { loading = false }
    } }
    fun submitBookingReview(id:String, rating:Int, comment:String) { viewModelScope.launch {
        loading = true
        try {
            Api.client.createReview("Bearer ${token ?: ""}", mapOf("booking" to id, "rating" to rating, "comment" to comment.trim()))
            message = "Thank you. Your verified booking review was submitted."
            loadBookings()
        } catch(e:Exception) { message = e.message ?: "Review could not be submitted." }
        finally { loading = false }
    } }
    fun logout(){
        val currentToken = token
        val appContext = getApplication<Application>()
        appContext.stopService(Intent(appContext, ProviderLocationService::class.java))
        sessionStore.clear()
        token=null; userRole="customer"; userName="Guest"; bookings=emptyList(); providerBookings=emptyList()
        if (currentToken != null) viewModelScope.launch {
            try { Api.client.logout("Bearer $currentToken") } catch (_: Exception) { /* local session remains cleared */ }
        }
    }
}

@Composable fun ServDealApp(vm: ServViewModel = viewModel()) {
    var tab by remember { mutableStateOf(0) }
    var selected by remember { mutableStateOf<ServiceItem?>(null) }
    var showLogin by remember { mutableStateOf(false) }
    Scaffold(containerColor=Canvas, bottomBar={
        NavigationBar(containerColor=Color.White) {
            listOf("Home","Services","Bookings","Account").forEachIndexed { i, label ->
                NavigationBarItem(selected=tab==i,onClick={tab=i;selected=null},icon={ Icon(when(i){0->Icons.Default.Home;1->Icons.Default.Search;2->Icons.Default.CalendarMonth;else->Icons.Default.Person},null) },label={Text(label)})
            }
        }
    }) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            Row(Modifier.fillMaxWidth().background(Color.White).padding(horizontal=20.dp, vertical=16.dp),verticalAlignment=Alignment.CenterVertically) {
                Box(Modifier.size(42.dp).background(Orange,CircleShape),contentAlignment=Alignment.Center){Text("S",color=Color.White,fontSize=24.sp,fontWeight=FontWeight.Black)}
                Spacer(Modifier.width(10.dp)); Column(Modifier.weight(1f)){Text("ServDeal",fontSize=21.sp,fontWeight=FontWeight.ExtraBold,color=Navy);Text("FIXING PROBLEMS, DELIVERING TRUST",fontSize=8.sp,color=Color.Gray,letterSpacing=1.sp)}
                IconButton(onClick={ if(vm.token==null) showLogin=true else vm.loadBookings() }) { Icon(Icons.Default.NotificationsNone,null,tint=Navy) }
            }
            when {
                selected!=null -> ServiceDetail(selected!!, vm=vm, onBack={selected=null}, onLogin={showLogin=true}, loggedIn=vm.token!=null)
                vm.token!=null && vm.userRole=="provider" -> ProviderDashboard(vm)
                tab==0 || tab==1 -> HomeContent(vm, onSelect={selected=it})
                tab==2 -> BookingContent(vm, onLogin={showLogin=true})
                else -> AccountContent(vm,onLogin={showLogin=true})
            }
        }
    }
    if(showLogin) LoginDialog(onDismiss={showLogin=false},onLogin={e,p->vm.login(e,p);showLogin=false},loading=vm.loading)
}


@Composable private fun ProviderDashboard(vm:ServViewModel) {
    val context = LocalContext.current
    var photoBookingId by remember { mutableStateOf("") }
    var completionOtpByBooking by remember { mutableStateOf<Map<String,String>>(emptyMap()) }
    val photoPicker = androidx.activity.compose.rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null && photoBookingId.isNotBlank()) vm.uploadWorkPhoto(photoBookingId, uri)
    }
    val locationPermissionLauncher = androidx.activity.compose.rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { permissions ->
        val locationGranted = permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true || permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        val notificationGranted = Build.VERSION.SDK_INT < 33 || permissions[Manifest.permission.POST_NOTIFICATIONS] == true
        vm.message = when {
            !locationGranted -> "Allow location permission to share live journey location."
            !notificationGranted -> "Allow notifications so Android can show the active journey GPS indicator."
            else -> "Background journey GPS permission granted."
        }
    }
    val activeJourneyIds = vm.providerBookings.filter { it.status == "on_the_way" }.mapNotNull { it._id }.distinct().joinToString(",")
    val hasLocationPermission = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val hasNotificationPermission = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    LaunchedEffect(activeJourneyIds, vm.token, hasLocationPermission, hasNotificationPermission) {
        val serviceIntent = Intent(context, ProviderLocationService::class.java)
        if (activeJourneyIds.isNotBlank() && vm.token != null && hasLocationPermission && hasNotificationPermission) {
            serviceIntent.putExtra(ProviderLocationService.EXTRA_TOKEN, vm.token)
            ContextCompat.startForegroundService(context, serviceIntent)
        } else {
            context.stopService(serviceIntent)
        }
    }
    var otpByBooking by remember { mutableStateOf<Map<String,String>>(emptyMap()) }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(verticalAlignment=Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Provider dashboard",fontSize=22.sp,fontWeight=FontWeight.Bold,color=Navy)
                Text("Paid booking requests and active jobs",fontSize=12.sp,color=Color.Gray)
            }
            TextButton(onClick={vm.loadProviderBookings()}) { Text("Refresh",color=Orange) }
        }
        if (vm.providerBookings.any { it.status == "on_the_way" }) {
            if (!hasLocationPermission || !hasNotificationPermission) {
                OutlinedButton(
                    onClick = {
                        val permissions = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
                        if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS)
                        locationPermissionLauncher.launch(permissions.toTypedArray())
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Enable background journey GPS") }
            } else {
                Text("Background journey GPS is active with a visible notification. Sharing stops when the trip ends.",fontSize=11.sp,color=Color.Gray)
            }
        }
        if(vm.message.isNotBlank()) Text(vm.message,color=Orange,fontSize=12.sp)
        if(vm.providerBookings.isEmpty()) {
            EmptyState("No paid bookings are assigned to your provider account.",onRetry={vm.loadProviderBookings()})
        } else LazyColumn(verticalArrangement=Arrangement.spacedBy(12.dp)) {
            items(vm.providerBookings) { booking ->
                val id = booking._id ?: ""
                Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=Color.White),shape=RoundedCornerShape(16.dp)) {
                    Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                        Text(booking.service?.name ?: booking.category ?: "Service booking",fontWeight=FontWeight.Bold,color=Navy,fontSize=17.sp)
                        Text("Booking: ${booking.bookingId ?: id}",fontSize=11.sp,color=Color.Gray)
                        Text("Customer: ${booking.customer?.name ?: "Customer"}",fontSize=13.sp,color=Navy)
                        Text("Status: ${booking.status ?: "unknown"}",fontWeight=FontWeight.Bold,color=Orange)
                        Text("Amount: ₹${booking.estimatedAmount ?: 0.0}",fontSize=13.sp,color=Navy)
                        when(booking.status) {
                            "pending" -> Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                                Button(onClick={vm.providerAction(id,"accept")},colors=ButtonDefaults.buttonColors(containerColor=Orange),modifier=Modifier.weight(1f)){Text("Accept")}
                                OutlinedButton(onClick={vm.providerAction(id,"reject")},modifier=Modifier.weight(1f)){Text("Decline")}
                            }
                            "upcoming" -> Button(onClick={vm.providerAction(id,"start")},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Start journey")}
                            "on_the_way" -> Button(onClick={vm.providerAction(id,"arrived")},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Mark arrived")}
                            "arrived" -> {
                                OutlinedTextField(value=otpByBooking[id] ?: "",onValueChange={otpByBooking=otpByBooking+(id to it.filter(Char::isDigit).take(6))},label={Text("Customer start OTP")},singleLine=true)
                                Button(onClick={vm.providerAction(id,"work",otpByBooking[id] ?: "")},enabled=(otpByBooking[id]?.length ?: 0)==6,modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Verify OTP & start work")}
                            }
                            "in_progress" -> {
                                Text("Upload at least one work completion photo, then enter the OTP sent to the customer.",color=Color.Gray,fontSize=12.sp)
                                OutlinedButton(onClick={photoBookingId=id;photoPicker.launch("image/*")},modifier=Modifier.fillMaxWidth()){Text("Upload work photo")}
                                OutlinedTextField(value=completionOtpByBooking[id] ?: "",onValueChange={completionOtpByBooking=completionOtpByBooking+(id to it.filter(Char::isDigit).take(6))},label={Text("Customer completion OTP")},singleLine=true)
                                Button(onClick={vm.completeProviderJob(id,completionOtpByBooking[id] ?: "")},enabled=(completionOtpByBooking[id]?.length ?: 0)==6&&!vm.loading,modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Verify OTP & complete job")}
                            }
                            else -> Text("No further provider action is available for this status.",color=Color.Gray,fontSize=12.sp)
                        }
                    }
                }
            }
        }
    }
}

@Composable private fun HomeContent(vm:ServViewModel,onSelect:(ServiceItem)->Unit) {
    LazyColumn(contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
        item {
            Column(Modifier.fillMaxWidth().background(Navy,RoundedCornerShape(22.dp)).padding(20.dp)) {
                Text("YOUR HOME, OUR CARE",color=Color(0xFFFFC58F),fontSize=11.sp,fontWeight=FontWeight.Bold)
                Spacer(Modifier.height(8.dp));Text("Trusted services\nat your doorstep.",fontSize=27.sp,lineHeight=32.sp,fontWeight=FontWeight.Bold,color=Color.White)
                Spacer(Modifier.height(8.dp));Text("Book verified professionals near you.",color=Color.White.copy(alpha=.8f))
                Spacer(Modifier.height(16.dp));Button(onClick={vm.loadServices()},colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Explore services")}
            }
        }
        item { Text("Popular services",fontSize=20.sp,fontWeight=FontWeight.Bold,color=Navy) }
        if(vm.loading && vm.services.isEmpty()) item { LinearProgressIndicator(Modifier.fillMaxWidth(),color=Orange) }
        if(vm.services.isEmpty()) item { EmptyState(vm.message.ifBlank{"Services are loading from the live ServDeal server."}, onRetry={vm.loadServices()}) }
        items(vm.services.take(30)) { service ->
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

@Composable private fun ServiceDetail(item:ServiceItem,vm:ServViewModel,onBack:()->Unit,onLogin:()->Unit,loggedIn:Boolean) {
    var address by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var pincode by remember { mutableStateOf("") }
    var latitude by remember { mutableStateOf("") }
    var longitude by remember { mutableStateOf("") }
    var scheduledAt by remember { mutableStateOf("") }
    var timeSlot by remember { mutableStateOf("10:00-11:00") }
    var paymentMethod by remember { mutableStateOf("payu") }
    val context = LocalContext.current
    val fusedLocationClient = remember { LocationServices.getFusedLocationProviderClient(context) }
    fun loadCustomerLocation() {
        try {
            fusedLocationClient.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, CancellationTokenSource().token)
                .addOnSuccessListener { location ->
                    if (location != null) {
                        latitude = location.latitude.toString()
                        longitude = location.longitude.toString()
                        vm.message = "Current location captured."
                    } else {
                        vm.message = "Location unavailable. Turn on device location and try again."
                    }
                }
                .addOnFailureListener { error -> vm.message = error.message ?: "Unable to read device location." }
        } catch (error: SecurityException) {
            vm.message = "Location permission is required."
        }
    }
    val locationPermissionLauncher = androidx.activity.compose.rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        if (permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true) {
            loadCustomerLocation()
        } else {
            vm.message = "Allow location permission to find providers near you."
        }
    }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        Text("‹  Back",Modifier.clickable{onBack()},color=Orange,fontWeight=FontWeight.Bold)
        Spacer(Modifier.height(16.dp))
        Text(item.name ?: "Service",fontSize=25.sp,fontWeight=FontWeight.Bold,color=Navy)
        Text(item.description ?: item.shortDescription ?: "Book a verified professional.",color=Color.Gray)
        Text("Catalogue starting price: ₹${item.basePrice ?: 0}",fontWeight=FontWeight.Bold,color=Orange)
        Spacer(Modifier.height(12.dp))
        if (!loggedIn) {
            Text("Sign in to find verified providers and create a booking.",color=Color.Gray)
            Button(onClick=onLogin,modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Login to book")}
        } else {
            Text("Find verified providers within 20 km",fontWeight=FontWeight.Bold,color=Navy)
            OutlinedTextField(address,{address=it},label={Text("Full service address")},modifier=Modifier.fillMaxWidth())
            OutlinedTextField(city,{city=it},label={Text("City / town")},modifier=Modifier.fillMaxWidth())
            OutlinedTextField(pincode,{pincode=it.filter(Char::isDigit).take(6)},label={Text("PIN code")},modifier=Modifier.fillMaxWidth())
            Button(onClick={
                val fineGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                val coarseGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                if (fineGranted || coarseGranted) loadCustomerLocation()
                else locationPermissionLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
            },modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Navy)){Text("Use my current location")}
            if (latitude.isNotBlank() && longitude.isNotBlank()) Text("Location captured: $latitude, $longitude",fontSize=12.sp,color=Color.Gray)
            OutlinedTextField(scheduledAt,{scheduledAt=it},label={Text("Booking date-time (ISO 8601)")},placeholder={Text("2027-01-15T10:00:00+05:30")},modifier=Modifier.fillMaxWidth())
            OutlinedTextField(timeSlot,{timeSlot=it},label={Text("Time slot")},modifier=Modifier.fillMaxWidth())
            Row(verticalAlignment=Alignment.CenterVertically) {
                RadioButton(selected=paymentMethod=="payu",onClick={paymentMethod="payu"});Text("Online")
                Spacer(Modifier.width(12.dp));RadioButton(selected=paymentMethod=="cod",onClick={paymentMethod="cod"});Text("Parts COD")
            }
            Button(onClick={vm.findNearby(item,latitude,longitude,scheduledAt,timeSlot)},enabled=!vm.loading&&latitude.isNotBlank()&&longitude.isNotBlank()&&scheduledAt.isNotBlank(),modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Find nearby providers")}
            if(vm.nearbyProviders.isNotEmpty()) {
                Text("Available providers",fontWeight=FontWeight.Bold,color=Navy)
                vm.nearbyProviders.forEach { provider ->
                    val id=provider._id.orEmpty()
                    Card(Modifier.fillMaxWidth().clickable{vm.selectProvider(id)},colors=CardDefaults.cardColors(containerColor=if(vm.selectedProviderId==id) Color(0xFFFFF1E5) else Color.White)) {
                        Column(Modifier.padding(12.dp)) {
                            Text(provider.shopName?.takeIf{it.isNotBlank()} ?: provider.fullName ?: "Verified provider",fontWeight=FontWeight.Bold,color=Navy)
                            Text("★ ${provider.rating ?: 0.0} • ${provider.distance ?: 0.0} km away",color=Color.Gray,fontSize=12.sp)
                            Text("Service ₹${provider.pricingQuote?.serviceFee ?: 0.0} + Labour ₹${provider.pricingQuote?.labourCharge ?: 0.0} + Travel ₹${provider.pricingQuote?.travelCharge ?: 0.0}",fontSize=12.sp,color=Navy)
                            Text("Estimated total ₹${provider.pricingQuote?.estimatedTotal ?: 0.0}",fontWeight=FontWeight.Bold,color=Orange)
                            if(vm.selectedProviderId==id) Text("Selected",color=Orange,fontWeight=FontWeight.Bold)
                        }
                    }
                }
                Button(onClick={vm.createCustomerBooking(item,vm.selectedProviderId,address,city,pincode,latitude,longitude,scheduledAt,timeSlot,paymentMethod)},enabled=!vm.loading&&vm.selectedProviderId.isNotBlank()&&address.isNotBlank(),modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Create booking")}
            }
            if (vm.pendingPayuOrder != null && vm.pendingPayuPaymentId != null) {
                if (vm.payuAwaitingGatewayResult) {
                    Button(
                        onClick = { vm.checkPendingPayuStatus() },
                        enabled = !vm.loading,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Navy)
                    ) { Text("Check payment status") }
                } else {
                    Button(
                        onClick = { (context as? Activity)?.let { vm.startPendingPayuCheckout(it) } ?: run { vm.message = "Unable to open the payment screen from this activity." } },
                        enabled = !vm.loading,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Orange)
                    ) { Text("Proceed to secure PayU checkout") }
                }
            }
            if(vm.loading) LinearProgressIndicator(Modifier.fillMaxWidth(),color=Orange)
            if(vm.message.isNotBlank()) Text(vm.message,color=Orange,fontSize=12.sp)
            Text("Customer GPS is captured with permission. Payment is confirmed only after server-side signature verification.",fontSize=11.sp,color=Color.Gray)
        }
    }
}

@Composable private fun BookingContent(vm:ServViewModel,onLogin:()->Unit) {
    var ratingByBooking by remember { mutableStateOf<Map<String,Int>>(emptyMap()) }
    var reviewByBooking by remember { mutableStateOf<Map<String,String>>(emptyMap()) }
    LaunchedEffect(vm.trackingBookingId) {
        val id = vm.trackingBookingId
        var firstFetch = true
        while (id.isNotBlank()) {
            val currentStatus = vm.trackingDetails?.get("status")?.toString().orEmpty()
            if (!firstFetch && currentStatus !in listOf("upcoming", "on_the_way", "arrived", "in_progress")) break
            vm.loadTracking(id)
            firstFetch = false
            delay(15_000)
        }
    }
    if(vm.token==null) { EmptyState("Login to view your real bookings.",onRetry=onLogin);return }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        Row(verticalAlignment=Alignment.CenterVertically){Text("My bookings",fontSize=22.sp,fontWeight=FontWeight.Bold,color=Navy);Spacer(Modifier.weight(1f));TextButton(onClick={vm.loadBookings()}){Text("Refresh",color=Orange)}}
        if(vm.bookings.isEmpty()) EmptyState("No bookings found in your account.",onRetry={vm.loadBookings()})
        else LazyColumn(verticalArrangement=Arrangement.spacedBy(10.dp)){
            items(vm.bookings){b->
                Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=Color.White)){
                    Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(7.dp)){
                        Text(b.bookingId ?: "ServDeal booking",fontWeight=FontWeight.Bold,color=Navy)
                        Text(b.status ?: "pending",color=Orange)
                        Text(b.category ?: b.service?.name ?: "Home service",color=Color.Gray)
                        Text("Tap to view booking tracking",Modifier.clickable{vm.loadTracking(b._id.orEmpty())},fontSize=11.sp,color=Color.Gray)
                        if (b.status=="completed" && b.customerRating==null && !b._id.isNullOrBlank()) {
                            Divider()
                            Text("Rate your service",fontWeight=FontWeight.Bold,color=Navy)
                            Row(horizontalArrangement=Arrangement.spacedBy(5.dp)) {
                                (1..5).forEach { score ->
                                    Text(if(score <= (ratingByBooking[b._id] ?: 5)) "★" else "☆",
                                        Modifier.clickable{ratingByBooking=ratingByBooking+(b._id!! to score)},
                                        color=Orange,fontSize=24.sp)
                                }
                            }
                            OutlinedTextField(value=reviewByBooking[b._id] ?: "",onValueChange={reviewByBooking=reviewByBooking+(b._id!! to it.take(500))},label={Text("Share your experience (optional)")},modifier=Modifier.fillMaxWidth(),maxLines=3)
                            Button(onClick={vm.submitBookingReview(b._id!!,ratingByBooking[b._id] ?: 5,reviewByBooking[b._id] ?: "")},enabled=!vm.loading,modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Submit review")}
                        } else if (b.customerRating!=null) {
                            Text("Your rating: ${b.customerRating} ★",color=Orange,fontWeight=FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
        if(vm.trackingBookingId.isNotBlank() && vm.trackingDetails!=null) {
            val detail=vm.trackingDetails!!
            val status=detail["status"]?.toString().orEmpty()
            val provider=detail["provider"] as? Map<*, *>
            val location=detail["providerLocation"] as? Map<*, *>
            Spacer(Modifier.height(12.dp))
            Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=Color(0xFFFFF1E5))){
                Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                    Text("Booking tracking",fontWeight=FontWeight.Bold,color=Navy)
                    Text("Status: " + status,color=Orange,fontWeight=FontWeight.Bold)
                    Text("Provider: " + (provider?.get("fullName") ?: provider?.get("shopName") ?: "Assigned provider"),color=Navy)
                    if(status=="on_the_way" && location!=null) {
                        Text("Provider live location: " + (location["lat"] ?: "—") + ", " + (location["lng"] ?: "—"),color=Navy)
                        Text("ETA: " + (detail["etaMinutes"] ?: "Updating") + " minutes",color=Color.Gray)
                    } else Text("Provider live GPS is shown only while the provider is travelling to you.",fontSize=12.sp,color=Color.Gray)
                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                        if(status=="arrived") TextButton(onClick={vm.requestCustomerOtp(vm.trackingBookingId,false)}){Text("Send start OTP",color=Orange)}
                        if(status=="in_progress") TextButton(onClick={vm.requestCustomerOtp(vm.trackingBookingId,true)}){Text("Send completion OTP",color=Orange)}
                    }
                }
            }
        }
        if(vm.message.isNotBlank()) Text(vm.message,color=Orange,fontSize=12.sp)
    }
}
@Composable private fun AccountContent(vm:ServViewModel,onLogin:()->Unit) {
    Column(Modifier.fillMaxSize().padding(20.dp)) {
        Text("My account",fontSize=23.sp,fontWeight=FontWeight.Bold,color=Navy);Spacer(Modifier.height(16.dp))
        Card(colors=CardDefaults.cardColors(containerColor=Color.White)){Row(Modifier.fillMaxWidth().padding(18.dp),verticalAlignment=Alignment.CenterVertically){Icon(Icons.Default.AccountCircle,null,tint=Orange,modifier=Modifier.size(42.dp));Spacer(Modifier.width(12.dp));Column(Modifier.weight(1f)){Text(vm.userName,fontWeight=FontWeight.Bold,color=Navy);Text(if(vm.token==null)"Sign in to sync your account" else "Connected to ServDeal",color=Color.Gray,fontSize=12.sp)};if(vm.token==null)Button(onClick=onLogin,colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Login")}else TextButton(onClick={vm.logout()}){Text("Logout",color=Orange)}}}
        Spacer(Modifier.height(14.dp));Text("ServDeal • Powered by your existing account and database",color=Color.Gray,fontSize=12.sp)
    }
}

@Composable private fun EmptyState(text:String,onRetry:()->Unit) { Column(Modifier.fillMaxWidth().padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally){Icon(Icons.Default.CloudOff,null,tint=Color.Gray,modifier=Modifier.size(34.dp));Spacer(Modifier.height(10.dp));Text(text,color=Color.Gray);TextButton(onClick=onRetry){Text("Try again",color=Orange)}} }

@Composable private fun LoginDialog(onDismiss:()->Unit,onLogin:(String,String)->Unit,loading:Boolean) {
    var email by remember{mutableStateOf("")};var password by remember{mutableStateOf("")}
    AlertDialog(onDismissRequest=onDismiss,title={Text("Login to ServDeal")},text={Column(verticalArrangement=Arrangement.spacedBy(10.dp)){OutlinedTextField(email,{email=it},label={Text("Email")},singleLine=true);OutlinedTextField(password,{password=it},label={Text("Password")},singleLine=true)}},confirmButton={Button(onClick={onLogin(email,password)},enabled=email.isNotBlank()&&password.isNotBlank()&&!loading,colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text(if(loading)"Please wait" else "Login")}},dismissButton={TextButton(onClick=onDismiss){Text("Cancel")}})
}
