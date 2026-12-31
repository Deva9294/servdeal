package com.servdeal.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.media.AudioAttributes
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import android.Manifest
import android.content.pm.PackageManager
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

/** Periodic native notification fallback. FCM remains the real-time path when configured. */
class NotificationSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val token = SessionStore(applicationContext).readAccessToken() ?: return Result.success()
        return try {
            val response = Api.client.getNotifications("Bearer $token")
            val notifications = response.data.orEmpty()
            val prefs = applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val lastSync = prefs.getLong(KEY_LAST_SYNC, 0L)
            val newestTimestamp = notifications.mapNotNull { parseTimestamp(it.createdAt) }.maxOrNull() ?: System.currentTimeMillis()

            if (lastSync > 0L) {
                notifications.filter { !it.isRead && parseTimestamp(it.createdAt)?.let { stamp -> stamp > lastSync } == true }
                    .forEach { item ->
                        val id = (item._id ?: item.createdAt ?: item.title.orEmpty()).hashCode()
                        postNotification(item.title ?: "ServDeal update", item.message ?: "You have a new update.", id)
                    }
            }
            prefs.edit().putLong(KEY_LAST_SYNC, maxOf(System.currentTimeMillis(), newestTimestamp)).apply()
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private fun postNotification(title: String, message: String, id: Int) {
        val context = applicationContext
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, "ServDeal alerts", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Payment, booking and worker job updates"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 180, 90, 180)
                setSound(Settings.System.DEFAULT_NOTIFICATION_URI, AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build())
            })
        }
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val pending = intent?.let { PendingIntent.getActivity(context, id, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()
        NotificationManagerCompat.from(context).notify(id, notification)
    }

    private fun parseTimestamp(value: String?): Long? {
        if (value.isNullOrBlank()) return null
        return try {
            val normalized = value.replace("Z", "+0000").replace(Regex("([+-]\\d\\d):(\\d\\d)$"), "$1$2")
            SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSZ", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(normalized)?.time
                ?: SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(normalized)?.time
        } catch (_: Exception) { null }
    }

    companion object {
        private const val PREFS = "servdeal_notification_sync"
        private const val KEY_LAST_SYNC = "last_sync_at"
        private const val CHANNEL_ID = "servdeal_updates_v2"

        fun schedule(context: Context) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            if (!prefs.contains(KEY_LAST_SYNC)) prefs.edit().putLong(KEY_LAST_SYNC, System.currentTimeMillis()).apply()
            val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
            val request = PeriodicWorkRequestBuilder<NotificationSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork("servdeal-notification-sync", ExistingPeriodicWorkPolicy.UPDATE, request)
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork("servdeal-notification-sync")
        }
    }
}