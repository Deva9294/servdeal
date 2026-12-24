package com.servdeal.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.Build
import android.os.IBinder
import android.os.Looper
import android.security.KeyStoreException
import android.util.Log
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.core.content.ContextCompat

/**
 * Shares moving GPS only for provider bookings currently marked on_the_way.
 * The verified shop location is never changed by this service.
 */
class ProviderLocationService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val fused by lazy { LocationServices.getFusedLocationProviderClient(this) }
    private var token: String? = null
    private var activeBookingIds: Set<String> = emptySet()
    private var locationCallback: LocationCallback? = null
    private var lastBookingRefreshAt = 0L

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        token = intent?.getStringExtra(EXTRA_TOKEN)
            ?: SessionStore(this).readAccessToken()
        if (token.isNullOrBlank()) {
            stopSelf()
            return START_NOT_STICKY
        }

        startTrackingNotification()
        scope.launch {
            try {
                activeBookingIds = fetchActiveBookingIds()
                lastBookingRefreshAt = System.currentTimeMillis()
                if (activeBookingIds.isEmpty()) {
                    stopSelf()
                } else {
                    startLocationUpdates()
                }
            } catch (error: Exception) {
                Log.w(TAG, "Unable to load active provider journeys", error)
                stopSelf()
            }
        }
        return START_STICKY
    }

    private suspend fun fetchActiveBookingIds(): Set<String> {
        val auth = "Bearer ${token ?: return emptySet()}"
        val bookings = Api.client.providerBookings(auth).data.orEmpty()
        return bookings.asSequence()
            .filter { it.status == "on_the_way" }
            .mapNotNull { it._id?.takeIf(String::isNotBlank) }
            .toSet()
    }

    private fun startLocationUpdates() {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) {
            stopSelf()
            return
        }
        if (locationCallback != null) return

        val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 15_000L)
            .setMinUpdateIntervalMillis(10_000L)
            .setWaitForAccurateLocation(false)
            .build()
        val callback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                val location = result.lastLocation ?: return
                scope.launch {
                    try {
                        if (System.currentTimeMillis() - lastBookingRefreshAt >= 30_000L) {
                            activeBookingIds = fetchActiveBookingIds()
                            lastBookingRefreshAt = System.currentTimeMillis()
                            if (activeBookingIds.isEmpty()) {
                                stopSelf()
                                return@launch
                            }
                        }
                        publishLocation(location)
                    } catch (error: Exception) {
                        Log.w(TAG, "Provider journey location update failed", error)
                    }
                }
            }
        }
        locationCallback = callback
        try {
            fused.requestLocationUpdates(request, callback, Looper.getMainLooper())
                .addOnFailureListener { error ->
                    Log.w(TAG, "Could not start provider GPS updates", error)
                    stopSelf()
                }
        } catch (error: SecurityException) {
            Log.w(TAG, "Location permission was revoked", error)
            stopSelf()
        }
    }

    private suspend fun publishLocation(location: Location) {
        val auth = "Bearer ${token ?: return}"
        val body = mapOf("lat" to location.latitude, "lng" to location.longitude)
        activeBookingIds.forEach { bookingId ->
            Api.client.updateBookingLocation(auth, bookingId, body)
        }
    }

    private fun startTrackingNotification() {
        val notification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            Notification.Builder(this)
        }
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("ServDeal journey location active")
            .setContentText("Your live location is shared with the customer only while travelling to the booking.")
            .setCategory(Notification.CATEGORY_SERVICE)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Active booking journey location",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Visible indicator while ServDeal shares provider GPS during an active journey."
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    override fun onDestroy() {
        locationCallback?.let { fused.removeLocationUpdates(it) }
        locationCallback = null
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_STOP = "com.servdeal.app.action.STOP_PROVIDER_LOCATION"
        const val EXTRA_TOKEN = "com.servdeal.app.extra.ACCESS_TOKEN"
        private const val TAG = "ServDealLocation"
        private const val CHANNEL_ID = "servdeal_provider_journey"
        private const val NOTIFICATION_ID = 7401
    }
}
