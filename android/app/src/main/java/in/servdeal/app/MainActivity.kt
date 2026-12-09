package com.servdeal.app

import android.os.Bundle
import android.net.Uri
import android.content.Context
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody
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
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay

private val Orange = Color(0xFFFF7A00)
private val Navy = Color(0xFF10264A)
private val Canvas = Color(0xFFF6F7F9)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        SessionStore.initialize(applicationContext)
        window.statusBarColor = android.graphics.Color.rgb(246,247,249)
        window.navigationBarColor = android.graphics.Color.WHITE
        setContent { MaterialTheme(colorScheme = lightColorScheme(primary=Orange, secondary=Navy, background=Canvas)) { ServDealApp() } }
    }
}

class ServViewModel : ViewModel() {
    var services by mutableStateOf<List<ServiceItem>>(emptyList()); private set
    var bookings by mutableStateOf<List<BookingItem>>(emptyList()); private set
    var nearby by mutableStateOf<List<ProviderItem>>(emptyList()); private set
    var providerJobs by mutableStateOf<List<BookingItem>>(emptyList()); private set
    var userRole by mutableStateOf("customer"); private set
    var providerOnline by mutableStateOf(false); private set
    var providerVerification by mutableStateOf("pending_verification"); private set
    var token by mutableStateOf<String?>(null); private set
    var userName by mutableStateOf("Guest"); private set
    var loading by mutableStateOf(false); private set
    var message by mutableStateOf("")
    init { restoreSession(); loadServices() }
    private fun restoreSession() {
        val savedToken = SessionStore.accessToken() ?: return
        token = savedToken
        viewModelScope.launch {
            try {
                val response = Api.client.me("Bearer $savedToken")
                // The backend /auth/me contract returns the authenticated account in the top-level user field.
                // Login already uses that same shape; restore must do so too or providers reopen as customers.
                userName = response.user?.name ?: "ServDeal User"
                userRole = response.user?.role ?: "customer"
                loadBookings()
                if (userRole == "provider") loadProviderDashboard()
            } catch (e: Exception) {
                if (e is retrofit2.HttpException && e.code() == 401) {
                    logout()
                } else {
                    message = "Saved session is offline; it will be checked when connection returns."
                }
            }
        }
    }
    fun loadServices() { viewModelScope.launch { loading=true; try { services=Api.client.services().data ?: emptyList(); message="" } catch(e:Exception){ message=e.message ?: "Unable to connect to ServDeal"; } finally { loading=false } } }
    fun login(email:String,password:String) { viewModelScope.launch { loading=true; try { val r=Api.client.login(mapOf("email" to email,"password" to password)); val access=r.token ?: throw IllegalStateException(r.message ?: "Login response did not include an access token"); SessionStore.save(access, r.refreshToken); token=access; userName=r.user?.name ?: "ServDeal User"; userRole=r.user?.role ?: "customer"; loadBookings(); if(userRole=="provider") loadProviderDashboard(); message="Login successful" } catch(e:Exception){ message=e.message ?: "Login failed" } finally { loading=false } } }
    fun loadBookings() { viewModelScope.launch { try { bookings=Api.client.myBookings("Bearer ${token ?: ""}").data ?: emptyList() } catch(e:Exception){ message=e.message ?: "Could not load bookings" } } }
    fun loadNearby(serviceSlug: String, lat: Double, lng: Double) { viewModelScope.launch { loading=true; try { nearby=Api.client.nearbyProviders(lat,lng,serviceSlug).data ?: emptyList(); message=if(nearby.isEmpty()) "No verified, online providers within 20 km." else "" } catch(e:Exception){ message=e.message ?: "Nearby providers could not be loaded" } finally { loading=false } } }
    fun createBooking(request: CreateBookingRequest, onPayment: (PayuDto)->Unit) { viewModelScope.launch { loading=true; try { val response=Api.client.createBooking("Bearer ${token ?: ""}",request); val payu=response.payu; if(response.requiresPayment) { if(payu?.action.isNullOrBlank() || payu?.params.isNullOrEmpty()) throw IllegalStateException("Secure payment details were not returned by ServDeal."); onPayment(payu!!) }; message=response.message ?: "Booking request submitted"; loadBookings() } catch(e:Exception){ message=e.message ?: "Booking could not be created" } finally { loading=false } } }
    fun loadProviderDashboard() {
        val auth = "Bearer ${token ?: ""}"
        viewModelScope.launch {
            loading = true
            try {
                val profile = Api.client.providerProfile(auth).data
                providerOnline = profile?.isOnline ?: false
                providerVerification = profile?.verificationStatus ?: "pending_verification"
                providerJobs = Api.client.providerBookings(auth).data ?: emptyList()
                message = ""
            } catch (e: Exception) {
                message = e.message ?: "Provider dashboard could not be loaded"
            } finally { loading = false }
        }
    }
    fun refreshProviderLocation(lat: Double, lng: Double) {
        viewModelScope.launch {
            try {
                Api.client.updateProviderLocation("Bearer ${token ?: ""}", mapOf("lat" to lat, "lng" to lng))
                message = "Provider GPS location updated"
                loadProviderDashboard()
            } catch (e: Exception) { message = e.message ?: "Could not update GPS location" }
        }
    }

    fun updateActiveBookingLocation(bookingId: String, lat: Double, lng: Double) {
        viewModelScope.launch {
            try {
                Api.client.updateBookingLocation(
                    "Bearer ${token ?: ""}",
                    bookingId,
                    mapOf("lat" to lat, "lng" to lng)
                )
            } catch (e: Exception) {
                message = e.message ?: "Live job location update failed"
            }
        }
    }
    fun toggleProviderAvailability() {
        viewModelScope.launch {
            try {
                val result = Api.client.toggleProviderOnline("Bearer ${token ?: ""}").data
                providerOnline = result?.get("isOnline") ?: providerOnline
                message = if (providerOnline) "You are now online" else "You are now offline"
            } catch (e: Exception) { message = e.message ?: "Availability could not be changed" }
        }
    }
    fun providerAction(bookingId: String, action: String) {
        viewModelScope.launch {
            loading = true
            try {
                val auth = "Bearer ${token ?: ""}"
                when (action) {
                    "accept" -> Api.client.acceptBooking(auth, bookingId)
                    "reject" -> Api.client.rejectBooking(auth, bookingId)
                    "start" -> Api.client.startBooking(auth, bookingId)
                    "arrived" -> Api.client.markArrived(auth, bookingId)
                    "work" -> Api.client.startWork(auth, bookingId)
                    "complete" -> Api.client.completeBooking(auth, bookingId)
                }
                message = "Booking updated"
                loadProviderDashboard()
            } catch (e: Exception) { message = e.message ?: "Booking action failed" }
            finally { loading = false }
        }
    }
    fun uploadWorkPhoto(context: Context, bookingId: String, uri: Uri) {
        viewModelScope.launch {
            loading = true
            try {
                val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
                require(mime in listOf("image/jpeg", "image/png", "image/webp")) { "Choose a JPG, PNG or WEBP image." }
                val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    ?: throw IllegalStateException("Could not read selected photo.")
                require(bytes.isNotEmpty() && bytes.size <= 8 * 1024 * 1024) { "Photo must be under 8 MB." }
                val body = bytes.toRequestBody(mime.toMediaTypeOrNull())
                val part = okhttp3.MultipartBody.Part.createFormData("photo", "work-proof.${mime.substringAfter('/')}", body)
                Api.client.uploadWorkPhoto("Bearer ${token ?: ""}", bookingId, part)
                message = "Work photo uploaded successfully"
                loadProviderDashboard()
            } catch (e: Exception) {
                message = e.message ?: "Work photo upload failed"
            } finally { loading = false }
        }
    }
    var tracking by mutableStateOf<TrackingDto?>(null); private set
    var trackingBookingId by mutableStateOf<String?>(null); private set
    var reviewBookingId by mutableStateOf<String?>(null); private set
    fun loadTracking(id: String) {
        viewModelScope.launch {
            loading = true
            try {
                tracking = Api.client.tracking("Bearer ${token ?: ""}", id).data
                    ?: throw IllegalStateException("Tracking information is unavailable.")
                trackingBookingId = id
                message = ""
            } catch (e: Exception) { message = e.message ?: "Could not load provider tracking" }
            finally { loading = false }
        }
    }
    fun closeTracking() { tracking = null; trackingBookingId = null }
    fun openReview(id: String) { reviewBookingId = id }
    fun closeReview() { reviewBookingId = null }
    fun submitReview(rating: Int, comment: String) {
        val id = reviewBookingId ?: return
        viewModelScope.launch {
            loading = true
            try {
                Api.client.createReview("Bearer ${token ?: ""}", mapOf("booking" to id, "rating" to rating, "comment" to comment))
                message = "Thank you. Your review was submitted."
                closeReview()
                loadBookings()
            } catch (e: Exception) { message = e.message ?: "Review could not be submitted" }
            finally { loading = false }
        }
    }
    fun logout(){ SessionStore.clear(); token=null; userName="Guest"; userRole="customer"; providerJobs=emptyList(); providerOnline=false; bookings=emptyList(); nearby=emptyList(); message="Logged out" }
}

@Composable fun ServDealApp(vm: ServViewModel = viewModel()) {
    var tab by remember { mutableStateOf(0) }
    var selected by remember { mutableStateOf<ServiceItem?>(null) }
    var showLogin by remember { mutableStateOf(false) }
    val isProvider = vm.token != null && vm.userRole == "provider"
    val labels = if (isProvider) listOf("Home", "Jobs", "Account") else listOf("Home", "Services", "Bookings", "Account")
    Scaffold(containerColor=Canvas, bottomBar={
        NavigationBar(containerColor=Color.White) {
            labels.forEachIndexed { i, label ->
                NavigationBarItem(selected=tab==i,onClick={tab=i;selected=null},icon={
                    Icon(when(label){"Home"->Icons.Default.Home;"Services"->Icons.Default.Search;"Bookings"->Icons.Default.CalendarMonth;"Jobs"->Icons.Default.Work;else->Icons.Default.Person},null)
                },label={Text(label)})
            }
        }
    }) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            Row(Modifier.fillMaxWidth().background(Color.White).padding(horizontal=20.dp, vertical=16.dp),verticalAlignment=Alignment.CenterVertically) {
                Box(Modifier.size(42.dp).background(Orange,CircleShape),contentAlignment=Alignment.Center){Text("S",color=Color.White,fontSize=24.sp,fontWeight=FontWeight.Black)}
                Spacer(Modifier.width(10.dp)); Column(Modifier.weight(1f)){Text("ServDeal",fontSize=21.sp,fontWeight=FontWeight.ExtraBold,color=Navy);Text(if(isProvider) "PROVIDER WORKSPACE" else "FIXING PROBLEMS, DELIVERING TRUST",fontSize=8.sp,color=Color.Gray,letterSpacing=1.sp)}
                IconButton(onClick={ if(vm.token==null) showLogin=true else if(isProvider) vm.loadProviderDashboard() else vm.loadBookings() }) { Icon(Icons.Default.NotificationsNone,null,tint=Navy) }
            }
            when {
                selected!=null -> ServiceDetail(selected!!, vm, onBack={selected=null}, onLogin={showLogin=true}, loggedIn=vm.token!=null)
                isProvider && tab==1 -> ProviderDashboard(vm)
                isProvider && tab==2 -> AccountContent(vm,onLogin={showLogin=true})
                !isProvider && (tab==0 || tab==1) -> HomeContent(vm, onSelect={selected=it})
                !isProvider && tab==2 -> BookingContent(vm, onLogin={showLogin=true})
                else -> AccountContent(vm,onLogin={showLogin=true})
            }
        }
    }
    if(showLogin) LoginDialog(onDismiss={showLogin=false},onLogin={e,p->vm.login(e,p);showLogin=false},loading=vm.loading)
}

@Composable private fun ProviderDashboard(vm: ServViewModel) {
    val context = androidx.compose.ui.platform.LocalContext.current
    fun captureProviderLocation() {
        val manager=context.getSystemService(android.content.Context.LOCATION_SERVICE) as android.location.LocationManager
        val location=try {
            manager.getLastKnownLocation(android.location.LocationManager.GPS_PROVIDER)
                ?: manager.getLastKnownLocation(android.location.LocationManager.NETWORK_PROVIDER)
        } catch (_: SecurityException) { null }
        if(location!=null) vm.refreshProviderLocation(location.latitude,location.longitude)
        else vm.message="Current GPS fix is unavailable. Turn on device location and try again."
    }
    val locationPermissionLauncher = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        if(grants[android.Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[android.Manifest.permission.ACCESS_COARSE_LOCATION] == true) captureProviderLocation()
        else vm.message="Location permission is required to update your provider GPS."
    }
    val locationPermissionGranted =
        androidx.core.content.ContextCompat.checkSelfPermission(context, android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED ||
        androidx.core.content.ContextCompat.checkSelfPermission(context, android.Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
    val activeJobId = vm.providerJobs.firstOrNull { it.status in listOf("on_the_way", "arrived", "in_progress") }?._id
    DisposableEffect(activeJobId, locationPermissionGranted) {
        val jobId = activeJobId
        if (jobId != null && locationPermissionGranted) {
            val manager = context.getSystemService(android.content.Context.LOCATION_SERVICE) as android.location.LocationManager
            val listener = object : android.location.LocationListener {
                override fun onLocationChanged(location: android.location.Location) {
                    vm.updateActiveBookingLocation(jobId, location.latitude, location.longitude)
                }
            }
            try {
                val provider = when {
                    manager.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER) -> android.location.LocationManager.GPS_PROVIDER
                    manager.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER) -> android.location.LocationManager.NETWORK_PROVIDER
                    else -> null
                }
                if (provider != null) {
                    manager.requestLocationUpdates(provider, 15_000L, 10f, listener, android.os.Looper.getMainLooper())
                } else {
                    vm.message = "Turn on device location to share live job tracking."
                }
            } catch (_: SecurityException) {
                vm.message = "Allow location permission to share live job tracking."
            }
            onDispose {
                try { manager.removeUpdates(listener) } catch (_: SecurityException) { }
            }
        } else {
            onDispose { }
        }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding=PaddingValues(16.dp), verticalArrangement=Arrangement.spacedBy(12.dp)) {
        item {
            Card(colors=CardDefaults.cardColors(containerColor=Color.White), shape=RoundedCornerShape(18.dp)) {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement=Arrangement.spacedBy(10.dp)) {
                    Text("Provider dashboard",fontSize=20.sp,fontWeight=FontWeight.Bold,color=Navy)
                    Text("Verification: ${vm.providerVerification.replace('_',' ')}",fontSize=12.sp,color=Color.Gray)
                    Row(verticalAlignment=Alignment.CenterVertically) {
                        Text(if(vm.providerOnline) "You are online" else "You are offline",fontWeight=FontWeight.SemiBold,color=if(vm.providerOnline) Color(0xFF16834A) else Color.Gray,modifier=Modifier.weight(1f))
                        Button(onClick={vm.toggleProviderAvailability()},enabled=vm.providerVerification=="verified",colors=ButtonDefaults.buttonColors(containerColor=if(vm.providerOnline) Navy else Orange)) { Text(if(vm.providerOnline) "Go offline" else "Go online") }
                    }
                    OutlinedButton(onClick={
                        val fine=androidx.core.content.ContextCompat.checkSelfPermission(context,android.Manifest.permission.ACCESS_FINE_LOCATION)==android.content.pm.PackageManager.PERMISSION_GRANTED
                        val coarse=androidx.core.content.ContextCompat.checkSelfPermission(context,android.Manifest.permission.ACCESS_COARSE_LOCATION)==android.content.pm.PackageManager.PERMISSION_GRANTED
                        if(fine || coarse) captureProviderLocation()
                        else locationPermissionLauncher.launch(arrayOf(android.Manifest.permission.ACCESS_FINE_LOCATION,android.Manifest.permission.ACCESS_COARSE_LOCATION))
                    },modifier=Modifier.fillMaxWidth()) { Text("Refresh shop GPS location") }
                    Text("Keep your shop location updated before going online. Only verified providers can receive requests.",fontSize=11.sp,color=Color.Gray)
                }
            }
        }
        item {
            Row(verticalAlignment=Alignment.CenterVertically) {
                Text("Booking requests & jobs",fontSize=18.sp,fontWeight=FontWeight.Bold,color=Navy,modifier=Modifier.weight(1f))
                TextButton(onClick={vm.loadProviderDashboard()}) { Text("Refresh",color=Orange) }
            }
        }
        if(vm.loading) item { LinearProgressIndicator(Modifier.fillMaxWidth(),color=Orange) }
        if(vm.providerJobs.isEmpty()) item { EmptyState(vm.message.ifBlank{"No provider bookings found yet."},onRetry={vm.loadProviderDashboard()}) }
        items(vm.providerJobs) { job ->
            Card(colors=CardDefaults.cardColors(containerColor=Color.White),shape=RoundedCornerShape(16.dp)) {
                Column(Modifier.fillMaxWidth().padding(15.dp),verticalArrangement=Arrangement.spacedBy(7.dp)) {
                    Text(job.bookingId ?: "ServDeal job",fontWeight=FontWeight.Bold,color=Navy)
                    Text(job.service?.name ?: job.category ?: "Service booking",color=Color.Gray,fontSize=12.sp)
                    Text("Status: ${job.status ?: "pending"}",color=Orange,fontWeight=FontWeight.SemiBold,fontSize=12.sp)
                    Row(horizontalArrangement=Arrangement.spacedBy(7.dp)) {
                        when(job.status) {
                            "pending" -> { Button(onClick={job._id?.let{vm.providerAction(it,"accept")}},colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Accept")}; OutlinedButton(onClick={job._id?.let{vm.providerAction(it,"reject")}}){Text("Reject")} }
                            "upcoming", "accepted" -> Button(onClick={job._id?.let{vm.providerAction(it,"start")}},colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("On the way")}
                            "on_the_way" -> Button(onClick={job._id?.let{vm.providerAction(it,"arrived")}},colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Arrived")}
                            "arrived" -> Button(onClick={job._id?.let{vm.providerAction(it,"work")}},colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Start work")}
                            "in_progress" -> {
                                val bookingId = job._id
                                val photoPicker = androidx.activity.compose.rememberLauncherForActivityResult(
                                    androidx.activity.result.contract.ActivityResultContracts.GetContent()
                                ) { uri -> if (uri != null && bookingId != null) vm.uploadWorkPhoto(context, bookingId, uri) }
                                Column(verticalArrangement=Arrangement.spacedBy(6.dp)) {
                                    OutlinedButton(onClick={photoPicker.launch("image/*")}) { Text(if((job.workPhotos?.size ?: 0)>0) "Add another work photo" else "Upload work photo") }
                                    Text("${job.workPhotos?.size ?: 0} work photo(s) uploaded",fontSize=11.sp,color=Color.Gray)
                                    Button(onClick={bookingId?.let{vm.providerAction(it,"complete")}},enabled=(job.workPhotos?.isNotEmpty()==true),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Complete job")}
                                }
                            }
                        }
                    }
                }
            }
        }
        if(vm.message.isNotBlank()) item { Text(vm.message,color=Color.Gray,fontSize=11.sp) }
    }
}

@Composable private fun HomeContent(vm:ServViewModel,onSelect:(ServiceItem)->Unit) {
    var serviceQuery by remember { mutableStateOf("") }
    val visibleServices = vm.services.filter { service ->
        service.name.orEmpty().contains(serviceQuery, ignoreCase = true) ||
            service.slug.orEmpty().contains(serviceQuery, ignoreCase = true)
    }
    LazyColumn(contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
        item {
            Column(Modifier.fillMaxWidth().background(Navy,RoundedCornerShape(22.dp)).padding(20.dp)) {
                Text("YOUR HOME, OUR CARE",color=Color(0xFFFFC58F),fontSize=11.sp,fontWeight=FontWeight.Bold)
                Spacer(Modifier.height(8.dp));Text("Trusted services\nat your doorstep.",fontSize=27.sp,lineHeight=32.sp,fontWeight=FontWeight.Bold,color=Color.White)
                Spacer(Modifier.height(8.dp));Text("Book verified professionals near you.",color=Color.White.copy(alpha=.8f))
                Spacer(Modifier.height(16.dp));Button(onClick={vm.loadServices()},colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Explore services")}
            }
        }
        item { Text("All services",fontSize=20.sp,fontWeight=FontWeight.Bold,color=Navy) }
        item {
            OutlinedTextField(
                value = serviceQuery,
                onValueChange = { serviceQuery = it },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                label = { Text("Search all services") },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) }
            )
        }
        if(vm.loading && vm.services.isEmpty()) item { LinearProgressIndicator(Modifier.fillMaxWidth(),color=Orange) }
        if(vm.services.isEmpty()) item { EmptyState(vm.message.ifBlank{"Services are loading from the live ServDeal server."}, onRetry={vm.loadServices()}) }
        if(vm.services.isNotEmpty() && visibleServices.isEmpty()) item { Text("No services match your search.", color=Color.Gray) }
        items(visibleServices) { service ->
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
    var showBooking by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().padding(20.dp)) {
        Text("‹  Back",Modifier.clickable{onBack()},color=Orange,fontWeight=FontWeight.Bold)
        Spacer(Modifier.height(22.dp));Box(Modifier.size(76.dp).background(Color(0xFFFFF1E5),RoundedCornerShape(20.dp)),contentAlignment=Alignment.Center){Icon(Icons.Default.HomeRepairService,null,tint=Orange,modifier=Modifier.size(38.dp))}
        Spacer(Modifier.height(18.dp));Text(item.name ?: "Service",fontSize=26.sp,fontWeight=FontWeight.Bold,color=Navy)
        Text(item.description ?: item.shortDescription ?: "Book trusted professionals with ServDeal.",color=Color.Gray)
        Spacer(Modifier.height(12.dp));Text("Starting price: ₹${item.basePrice ?: 0}",fontWeight=FontWeight.Bold,color=Orange)
        Spacer(Modifier.height(22.dp));Text("Booking requires a verified, available provider and your service address. These are validated by the live ServDeal backend.",color=Color.Gray)
        Spacer(Modifier.height(18.dp));Button(onClick={if(loggedIn) showBooking=true else onLogin()},modifier=Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text(if(loggedIn)"Find nearby providers & book" else "Login to continue")}
    }
    if(showBooking) NativeBookingDialog(item,vm,onDismiss={showBooking=false})
}

@Composable private fun BookingContent(vm:ServViewModel,onLogin:()->Unit) {
    if(vm.token==null) { EmptyState("Login to view your real bookings.",onRetry=onLogin);return }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        Row(verticalAlignment=Alignment.CenterVertically){Text("My bookings",fontSize=22.sp,fontWeight=FontWeight.Bold,color=Navy);Spacer(Modifier.weight(1f));TextButton(onClick={vm.loadBookings()}){Text("Refresh",color=Orange)}}
        if(vm.bookings.isEmpty()) EmptyState("No bookings found in your account.",onRetry={vm.loadBookings()})
        else LazyColumn(verticalArrangement=Arrangement.spacedBy(10.dp)){items(vm.bookings){b->
            Card(colors=CardDefaults.cardColors(containerColor=Color.White)){Column(Modifier.fillMaxWidth().padding(16.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                Text(b.bookingId ?: "ServDeal booking",fontWeight=FontWeight.Bold,color=Navy)
                Text(b.status ?: "pending",color=Orange)
                Text(b.category ?: b.service?.name ?: "Home service",color=Color.Gray)
                val id=b._id
                if(b.status in listOf("upcoming","accepted","on_the_way","arrived","in_progress") && id!=null) {
                    OutlinedButton(onClick={vm.loadTracking(id)}) { Text("Track provider & ETA") }
                }
                if(b.status=="completed" && b.customerRating==null && id!=null) {
                    Button(onClick={vm.openReview(id)},colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Rate your service")}
                } else if(b.customerRating!=null) {
                    Text("Your rating: ${b.customerRating}/5",fontSize=12.sp,color=Color.Gray)
                }
            }}
        }}
        if(vm.message.isNotBlank()) Text(vm.message,color=Color.Gray,fontSize=12.sp)
    }
    LaunchedEffect(vm.trackingBookingId) {
        val activeBookingId = vm.trackingBookingId
        while (activeBookingId != null) {
            delay(15_000L)
            if (vm.trackingBookingId == activeBookingId) vm.loadTracking(activeBookingId)
            else break
        }
    }
    vm.tracking?.let { info ->
        AlertDialog(onDismissRequest={vm.closeTracking()},title={Text("Provider tracking")},
            text={Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
                Text("Booking status: ${info.status ?: "Updating"}")
                Text(if(info.locationFresh) "Provider GPS: Live / recently updated" else "Provider GPS: Waiting for a fresh location")
                Text("Estimated arrival: ${info.etaMinutes?.let { "${it} min" } ?: "Not available"}")
                val lat=info.providerLocation?.get("lat") ?: info.providerLocation?.get("latitude")
                val lng=info.providerLocation?.get("lng") ?: info.providerLocation?.get("longitude")
                if(lat!=null && lng!=null) Text("Location: $lat, $lng",fontSize=12.sp,color=Color.Gray)
                Text("Tracking refreshes automatically every 15 seconds while this screen is open.",fontSize=11.sp,color=Color.Gray)
            }},
            confirmButton={TextButton(onClick={vm.trackingBookingId?.let{vm.loadTracking(it)}}){Text("Refresh now")}},
            dismissButton={TextButton(onClick={vm.closeTracking()}){Text("Close")}})
    }
    vm.reviewBookingId?.let { id ->
        ReviewDialog(loading=vm.loading,onDismiss={vm.closeReview()},onSubmit={rating,comment->vm.submitReview(rating,comment)})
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

@Composable private fun ReviewDialog(loading:Boolean,onDismiss:()->Unit,onSubmit:(Int,String)->Unit) {
    var rating by remember { mutableIntStateOf(5) }
    var comment by remember { mutableStateOf("") }
    AlertDialog(onDismissRequest=onDismiss,title={Text("Rate your service")},
        text={Column(verticalArrangement=Arrangement.spacedBy(10.dp)){
            Text("How was your experience?")
            Row(horizontalArrangement=Arrangement.spacedBy(4.dp)){
                (1..5).forEach { value ->
                    IconButton(onClick={rating=value}) { Icon(if(value<=rating) Icons.Default.Star else Icons.Default.StarBorder,contentDescription="$value stars",tint=Orange) }
                }
            }
            OutlinedTextField(value=comment,onValueChange={comment=it},label={Text("Write a review (optional)")},minLines=2)
        }},
        confirmButton={Button(onClick={onSubmit(rating,comment)},enabled=!loading,colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text("Submit review")}},
        dismissButton={TextButton(onClick=onDismiss){Text("Cancel")}})
}

@Composable private fun LoginDialog(onDismiss:()->Unit,onLogin:(String,String)->Unit,loading:Boolean) {
    var email by remember{mutableStateOf("")};var password by remember{mutableStateOf("")}
    AlertDialog(onDismissRequest=onDismiss,title={Text("Login to ServDeal")},text={Column(verticalArrangement=Arrangement.spacedBy(10.dp)){OutlinedTextField(email,{email=it},label={Text("Email")},singleLine=true);OutlinedTextField(password,{password=it},label={Text("Password")},singleLine=true)}},confirmButton={Button(onClick={onLogin(email,password)},enabled=email.isNotBlank()&&password.isNotBlank()&&!loading,colors=ButtonDefaults.buttonColors(containerColor=Orange)){Text(if(loading)"Please wait" else "Login")}},dismissButton={TextButton(onClick=onDismiss){Text("Cancel")}})
}
