package com.servdeal.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.view.Gravity
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import java.net.URLEncoder

/**
 * Isolated hosted PayU checkout. The rest of ServDeal remains fully native.
 * The server-signed PayU fields are POSTed as form data; secrets are never
 * reconstructed in the app and the existing backend callback verifies payment.
 */
class PayuCheckoutActivity : ComponentActivity() {
    private var callbackHost: String? = null
    private var callbackSubmitted = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val action = intent.getStringExtra(EXTRA_ACTION).orEmpty()
        val keys = intent.getStringArrayListExtra(EXTRA_KEYS).orEmpty()
        val values = intent.getStringArrayListExtra(EXTRA_VALUES).orEmpty()
        val params = keys.zip(values).toMap()
        val actionUri = runCatching { Uri.parse(action) }.getOrNull()
        val host = actionUri?.host
        if (actionUri?.scheme != "https" || host == null || host !in PAYU_HOSTS || params.isEmpty() || keys.size != values.size) {
            finishWithError("Invalid PayU checkout details.")
            return
        }
        val callback = params["surl"].orEmpty()
        val callbackUri = runCatching { Uri.parse(callback) }.getOrNull()
        val callbackHostValue = callbackUri?.host
        if (callbackUri?.scheme != "https" || callbackHostValue.isNullOrBlank()) {
            finishWithError("Secure payment callback is missing.")
            return
        }
        callbackHost = callbackHostValue

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 24, 24, 24)
            gravity = Gravity.CENTER_HORIZONTAL
        }
        root.addView(TextView(this).apply {
            text = "Secure payment • PayU"
            textSize = 18f
            gravity = Gravity.CENTER
        }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        root.addView(ProgressBar(this).apply { isIndeterminate = true },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = 18 })
        val web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.allowFileAccessFromFileURLs = false
            settings.allowUniversalAccessFromFileURLs = false
            settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    val page = runCatching { Uri.parse(url.orEmpty()) }.getOrNull()
                    if (page?.host == callbackHost && page?.path.orEmpty().contains("/api/v1/payments/payu/callback")) {
                        callbackSubmitted = true
                    }
                    super.onPageStarted(view, url, favicon)
                }

                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return true
                    val nextHost = uri.host
                    if (uri.scheme != "https") return true
                    if (nextHost != null && nextHost in PAYU_HOSTS) return false
                    if (nextHost == callbackHost && uri.path.orEmpty().contains("/api/v1/payments/payu/callback")) {
                        callbackSubmitted = true
                        return false
                    }
                    if (callbackSubmitted) {
                        setResult(Activity.RESULT_OK)
                        finish()
                        return true
                    }
                    return true
                }
            }
        }
        root.addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f).apply { topMargin = 18 })
        setContentView(root)

        val body = params.entries.joinToString("&") { (key, value) ->
            URLEncoder.encode(key, "UTF-8") + "=" + URLEncoder.encode(value, "UTF-8")
        }
        web.postUrl(action, body.toByteArray(Charsets.UTF_8))
    }

    private fun finishWithError(message: String) {
        setResult(Activity.RESULT_CANCELED, Intent().putExtra(EXTRA_ERROR, message))
        finish()
    }

    companion object {
        private const val EXTRA_ACTION = "payu_action"
        private const val EXTRA_KEYS = "payu_keys"
        private const val EXTRA_VALUES = "payu_values"
        const val EXTRA_ERROR = "payu_error"
        private val PAYU_HOSTS = setOf("secure.payu.in", "sandboxsecure.payu.in")

        fun createIntent(context: Context, payload: PayuDto): Intent {
            val keys = ArrayList(payload.params.orEmpty().keys)
            val values = ArrayList(keys.map { payload.params.orEmpty()[it].orEmpty() })
            return Intent(context, PayuCheckoutActivity::class.java).apply {
                putExtra(EXTRA_ACTION, payload.action)
                putStringArrayListExtra(EXTRA_KEYS, keys)
                putStringArrayListExtra(EXTRA_VALUES, values)
            }
        }
    }
}