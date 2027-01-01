package com.servdeal.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.TextButton
import androidx.compose.material3.Text
import androidx.compose.material3.lightColorScheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontFeatureSettings
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object ServDealDesign {
    val Orange = Color(0xFFFF7A00)
    val OrangePressed = Color(0xFFE66D00)
    val Navy = Color(0xFF0B1F4D)
    val NavySoft = Color(0xFF183665)
    val Canvas = Color(0xFFF6F7FA)
    val Surface = Color(0xFFFFFFFF)
    val TextPrimary = Color(0xFF17243B)
    val TextSecondary = Color(0xFF68758A)
    val Border = Color(0xFFE5EAF1)
    val Success = Color(0xFF16834A)
    val Warning = Color(0xFF9A6500)
    val Danger = Color(0xFFB42318)
    val Info = Color(0xFF2458A6)

    val Space2 = 4.dp
    val Space3 = 8.dp
    val Space4 = 12.dp
    val Space5 = 16.dp
    val Space6 = 20.dp
    val Space8 = 28.dp
    val Space10 = 36.dp

    val RadiusSmall = 10.dp
    val RadiusMedium = 16.dp
    val RadiusLarge = 24.dp
    val RadiusPill = 100.dp

    val PriceStyle = TextStyle(
        fontFamily = FontFamily.Default,
        fontFeatureSettings = FontFeatureSettings("tnum"),
        fontWeight = FontWeight.Bold
    )
    val OtpStyle = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontFeatureSettings = FontFeatureSettings("tnum"),
        letterSpacing = 3.sp
    )
}

@Composable
fun ServDealTheme(
    darkTheme: Boolean = false,
    highContrast: Boolean = false,
    content: @Composable () -> Unit
) {
    val colors = if (darkTheme) {
        darkColorScheme(
            primary = ServDealDesign.Orange,
            secondary = Color(0xFFFFB36B),
            background = Color(0xFF101827),
            surface = Color(0xFF172338),
            onPrimary = Color.White,
            onSecondary = ServDealDesign.Navy,
            onBackground = Color(0xFFF5F7FB),
            onSurface = Color(0xFFF5F7FB),
            outline = Color(0xFF53627A)
        )
    } else {
        lightColorScheme(
            primary = ServDealDesign.Orange,
            onPrimary = Color.White,
            secondary = ServDealDesign.Navy,
            background = if (highContrast) Color.White else ServDealDesign.Canvas,
            surface = Color.White,
            onBackground = Color(0xFF111827),
            onSurface = Color(0xFF111827),
            outline = if (highContrast) Color(0xFF65758B) else ServDealDesign.Border
        )
    }
    MaterialTheme(colorScheme = colors, content = content)
}

@Composable
fun AppHeader(
    title: String,
    subtitle: String? = null,
    modifier: Modifier = Modifier,
    leading: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null
) {
    Row(
        modifier = modifier.fillMaxWidth().background(ServDealDesign.Surface)
            .padding(horizontal = 18.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (leading != null) { leading(); Spacer(Modifier.width(10.dp)) }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold, color = ServDealDesign.Navy)
            if (!subtitle.isNullOrBlank()) Text(subtitle, style = MaterialTheme.typography.labelSmall, color = ServDealDesign.TextSecondary)
        }
        trailing?.invoke()
    }
}

@Composable
fun SectionTitle(title: String, subtitle: String? = null, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onBackground)
        if (!subtitle.isNullOrBlank()) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = ServDealDesign.TextSecondary)
    }
}

@Composable
fun ServDealCard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(ServDealDesign.RadiusMedium),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
        content = { Column(Modifier.padding(ServDealDesign.Space5), content = { content() }) }
    )
}

@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false
) {
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        modifier = modifier.fillMaxWidth().height(52.dp),
        shape = RoundedCornerShape(ServDealDesign.RadiusMedium),
        colors = ButtonDefaults.buttonColors(containerColor = ServDealDesign.Orange, disabledContainerColor = ServDealDesign.Orange.copy(alpha = .45f))
    ) {
        if (loading) CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp)
        else Text(text, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.fillMaxWidth().height(50.dp),
        shape = RoundedCornerShape(ServDealDesign.RadiusMedium)
    ) { Text(text, color = ServDealDesign.Navy, fontWeight = FontWeight.SemiBold) }
}

@Composable
fun StatusChip(label: String, tone: String = "neutral") {
    val color = when (tone.lowercase()) {
        "success", "completed", "verified", "accepted" -> ServDealDesign.Success
        "warning", "pending", "on_hold" -> ServDealDesign.Warning
        "danger", "failed", "rejected", "cancelled" -> ServDealDesign.Danger
        "info", "active", "on_the_way" -> ServDealDesign.Info
        else -> ServDealDesign.TextSecondary
    }
    Surface(color = color.copy(alpha = .10f), shape = CircleShape) {
        Text(label, modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp), color = color, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun ServDealBottomSheet(onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(topStart = ServDealDesign.RadiusLarge, topEnd = ServDealDesign.RadiusLarge)
    ) { content() }
}

@Composable
fun EmptyState(title: String, description: String? = null, actionLabel: String? = null, onAction: (() -> Unit)? = null) {
    Column(Modifier.fillMaxWidth().padding(ServDealDesign.Space8), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = ServDealDesign.Navy)
        if (!description.isNullOrBlank()) Text(description, style = MaterialTheme.typography.bodySmall, color = ServDealDesign.TextSecondary)
        if (!actionLabel.isNullOrBlank() && onAction != null) SecondaryButton(actionLabel, onAction)
    }
}

@Composable
fun ErrorBanner(message: String, onRetry: (() -> Unit)? = null) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(ServDealDesign.RadiusSmall))
            .background(ServDealDesign.Danger.copy(alpha = .07f))
            .border(1.dp, ServDealDesign.Danger.copy(alpha = .18f), RoundedCornerShape(ServDealDesign.RadiusSmall))
            .padding(ServDealDesign.Space4),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(message, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodySmall, color = ServDealDesign.Danger)
        if (onRetry != null) TextButton(onClick = onRetry) { Text("Retry", color = ServDealDesign.Danger, fontWeight = FontWeight.Bold) }
    }
}

@Composable
fun OfflineBanner(visible: Boolean) {
    if (visible) Surface(color = Color(0xFFFFF2DB), modifier = Modifier.fillMaxWidth()) {
        Text("You are offline. Changes will sync when connection returns.", modifier = Modifier.padding(horizontal = 16.dp, vertical = 9.dp), color = Color(0xFF805000), style = MaterialTheme.typography.labelSmall)
    }
}

@Composable
fun SkeletonBlock(modifier: Modifier = Modifier, height: androidx.compose.ui.unit.Dp = 16.dp, radius: androidx.compose.ui.unit.Dp = 8.dp) {
    Box(modifier.height(height).clip(RoundedCornerShape(radius)).background(Color(0xFFE8EDF4)))
}

@Composable
fun PriceText(value: String, modifier: Modifier = Modifier) {
    Text(value, modifier = modifier, style = ServDealDesign.PriceStyle, color = ServDealDesign.Navy)
}

@Composable
fun OtpText(value: String, modifier: Modifier = Modifier) {
    Text(value, modifier = modifier, style = ServDealDesign.OtpStyle, color = ServDealDesign.Navy)
}
