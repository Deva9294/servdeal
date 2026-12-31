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
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.launch

private const val SERVDEAL_CHANNEL_ID = "servdeal_updates_v2"
private const val FCM_PREFS = "servdeal_fcm"
private const val PENDING_FCM_TOKEN = "pending_token"

class ServDealFirebaseMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        getSharedPreferences(FCM_PREFS, Context.MODE_PRIVATE).edit()
            .putString(PENDING_FCM_TOKEN, token).apply()
        FcmTokenRegistrar.register(this, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.notification?.title
            ?: message.data["title"] ?: "ServDeal update"
        val body = message.notification?.body
            ?: message.data["body"] ?: "You have a new update."
        val notificationId = (message.data["notificationId"] ?: message.messageId ?: title).hashCode()
        val intent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            putExtra("servdeal_notification_link", message.data["link"])
            putExtra("servdeal_notification_id", message.data["notificationId"])
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pendingIntent = intent?.let {
            PendingIntent.getActivity(
                this, notificationId, it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(SERVDEAL_CHANNEL_ID, "ServDeal alerts", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Payment, booking and worker job updates"
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 180, 90, 180)
                    setSound(Settings.System.DEFAULT_NOTIFICATION_URI, AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build())
                }
            )
        }
        val notification = NotificationCompat.Builder(this, SERVDEAL_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .build()
        NotificationManagerCompat.from(this).notify(notificationId, notification)
    }
}

object FcmTokenRegistrar {
    fun refresh(context: Context) {
        FirebaseMessaging.getInstance().token.addOnSuccessListener { token -> register(context, token) }
    }

    fun register(context: Context, token: String) {
        val accessToken = SessionStore(context).readAccessToken() ?: return
        kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
            try {
                val response = Api.client.registerFcmToken(
                    "Bearer $accessToken", mapOf("token" to token, "platform" to "android")
                )
                if (response.success) {
                    context.getSharedPreferences(FCM_PREFS, Context.MODE_PRIVATE).edit()
                        .remove(PENDING_FCM_TOKEN).apply()
                }
            } catch (_: Exception) {
                // Keep token locally; the next sign-in/refresh can register it again.
            }
        }
    }
}
