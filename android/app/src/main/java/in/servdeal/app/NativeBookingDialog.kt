package com.servdeal.app

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.location.LocationListener
import android.os.Handler
import android.os.Looper
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat

@Composable
fun NativeBookingDialog(service: ServiceItem, vm: ServViewModel, onDismiss: () -> Unit) {
    val context = LocalContext.current
    var latitude by remember { mutableStateOf<Double?>(null) }
    var longitude by remember { mutableStateOf<Double?>(null) }
    var address by remember { mutableStateOf("") }
    var selectedDate by remember { mutableStateOf<Calendar?>(null) }
    var selectedHour by remember { mutableIntStateOf(10) }
    var selectedMinute by remember { mutableIntStateOf(0) }
    var slot by remember { mutableStateOf("10:00 AM - 12:00 PM") }
    var status by remember { mutableStateOf("Location is required to find verified providers within 20 km.") }
    var selected by remember { mutableStateOf<ProviderItem?>(null) }
    var activeLocationListener by remember { mutableStateOf<LocationListener?>(null) }
    var locationTimeout by remember { mutableStateOf<Runnable?>(null) }
    val locationHandler = remember { Handler(Looper.getMainLooper()) }

    fun readLocation() {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        try {
            activeLocationListener?.let { manager.removeUpdates(it) }
            locationTimeout?.let { locationHandler.removeCallbacks(it) }
            val providers = manager.getProviders(true)
            val provider = when {
                providers.contains(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
                providers.contains(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
                else -> null
            }
            if (provider == null) {
                status = "Device location is turned off. Enable GPS/location and retry."
                return
            }

            status = "Getting a fresh location fix... This may take up to 15 seconds."
            val listener = object : LocationListener {
                override fun onLocationChanged(location: android.location.Location) {
                    locationTimeout?.let { locationHandler.removeCallbacks(it) }
                    manager.removeUpdates(this)
                    activeLocationListener = null
                    locationTimeout = null
                    latitude = location.latitude
                    longitude = location.longitude
                    status = "Fresh location acquired. Searching providers within 20 km..."
                    vm.loadNearby(service.slug ?: "", location.latitude, location.longitude)
                }

                override fun onProviderDisabled(providerName: String) {
                    if (providerName == provider) {
                        manager.removeUpdates(this)
                        locationTimeout?.let { locationHandler.removeCallbacks(it) }
                        activeLocationListener = null
                        locationTimeout = null
                        status = "Location provider was disabled. Enable device location and retry."
                    }
                }
            }
            activeLocationListener = listener
            manager.requestSingleUpdate(provider, listener, Looper.getMainLooper())
            val timeout = Runnable {
                activeLocationListener?.let { manager.removeUpdates(it) }
                activeLocationListener = null
                locationTimeout = null
                status = "Could not get a fresh location within 15 seconds. Move outdoors or retry."
            }
            locationTimeout = timeout
            locationHandler.postDelayed(timeout, 15_000L)
        } catch (_: SecurityException) {
            status = "Location permission was denied. Allow location access and retry."
        } catch (_: IllegalArgumentException) {
            status = "No usable location provider found. Enable GPS/location and retry."
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            activeLocationListener?.let {
                val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
                try { manager.removeUpdates(it) } catch (_: SecurityException) { }
            }
            locationTimeout?.let { locationHandler.removeCallbacks(it) }
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        if (grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true) readLocation()
        else status = "Location permission is needed for nearby provider search."
    }

    // Refresh the customer's booking list after the hosted PayU hand-off returns.
    val payuCheckoutLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        vm.loadBookings()
        status = "Payment hand-off finished. Refresh bookings to confirm the server-verified payment status."
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Book " + (service.name ?: "service")) },
        text = {
            LazyColumn(
                modifier = Modifier.heightIn(max = 500.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                item { Text(status, color = Color.Gray) }
                item {
                    OutlinedButton(onClick = {
                        val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        if (fine || coarse) readLocation()
                        else permissionLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                    }, modifier = Modifier.fillMaxWidth()) { Text("Use my current GPS location") }
                }
                item { OutlinedTextField(address, { address = it }, label = { Text("Full service address") }, modifier = Modifier.fillMaxWidth()) }
                item {
                    OutlinedButton(onClick = {
                        val now = Calendar.getInstance()
                        DatePickerDialog(context, { _, year, month, day ->
                            val chosen = Calendar.getInstance().apply {
                                set(Calendar.YEAR, year); set(Calendar.MONTH, month); set(Calendar.DAY_OF_MONTH, day)
                                set(Calendar.HOUR_OF_DAY, selectedHour); set(Calendar.MINUTE, selectedMinute); set(Calendar.SECOND, 0)
                            }
                            selectedDate = chosen
                        }, now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH)).apply {
                            datePicker.minDate = System.currentTimeMillis()
                        }.show()
                    }, modifier = Modifier.fillMaxWidth()) {
                        Text(selectedDate?.let { SimpleDateFormat("dd MMM yyyy", Locale.getDefault()).format(it.time) } ?: "Choose service date")
                    }
                }
                item {
                    OutlinedButton(onClick = {
                        TimePickerDialog(context, { _, hour, minute ->
                            selectedHour = hour; selectedMinute = minute
                            selectedDate?.let { it.set(Calendar.HOUR_OF_DAY, hour); it.set(Calendar.MINUTE, minute) }
                        }, selectedHour, selectedMinute, false).show()
                    }, modifier = Modifier.fillMaxWidth()) {
                        val displayHour = if (selectedHour % 12 == 0) 12 else selectedHour % 12
                        Text(String.format(Locale.getDefault(), "Choose time • %02d:%02d %s", displayHour, selectedMinute, if (selectedHour < 12) "AM" else "PM"))
                    }
                }
                item { OutlinedTextField(slot, { slot = it }, label = { Text("Preferred time slot") }, modifier = Modifier.fillMaxWidth()) }
                item { Text("Available verified providers", style = MaterialTheme.typography.titleMedium) }
                if (vm.loading) item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
                if (vm.nearby.isEmpty()) item { Text(vm.message.ifBlank { "Share GPS location to search." }, color = Color.Gray) }
                items(vm.nearby) { provider ->
                    Card(
                        modifier = Modifier.fillMaxWidth().clickable { selected = provider },
                        colors = CardDefaults.cardColors(
                            containerColor = if (selected?._id == provider._id) Color(0xFFFFF1E5) else Color.White
                        )
                    ) {
                        Column(Modifier.padding(12.dp)) {
                            Text(provider.shopName ?: provider.fullName ?: "Verified provider")
                            Text((provider.distance ?: 0.0).toString() + " km away • Labour ₹" + (provider.labourCharge ?: 0.0), color = Color.Gray)
                            if (selected?._id == provider._id) Text("Selected", color = Color(0xFFFF7A00))
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = !vm.loading,
                onClick = {
                    val lat = latitude
                    val lng = longitude
                    val provider = selected
                    val date = selectedDate
                    if (lat == null || lng == null || provider == null || address.isBlank() || date == null) {
                        status = "GPS, provider, full address and service date/time are required."
                    } else {
                        date.set(Calendar.HOUR_OF_DAY, selectedHour)
                        date.set(Calendar.MINUTE, selectedMinute)
                        date.set(Calendar.SECOND, 0)
                        if (!date.after(Calendar.getInstance())) {
                            status = "Choose a future service date and time."
                            return@Button
                        }
                        val rawIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ", Locale.US).format(date.time)
                        val iso = rawIso.replace(Regex("([+-]\\d{2})(\\d{2})$"), "$1:$2")
                        vm.createBooking(
                            CreateBookingRequest(service._id ?: service.slug ?: "", provider._id ?: "", iso, slot, ServiceAddress(address, lat, lng))
                        ) { payu ->
                            try { payuCheckoutLauncher.launch(PayuCheckoutActivity.createIntent(context, payu)) }
                            catch (_: Exception) { status = "Could not open the secure PayU checkout." }
                        }
                    }
                }
            ) { Text(if (vm.loading) "Please wait" else "Continue to payment") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } }
    )
}
