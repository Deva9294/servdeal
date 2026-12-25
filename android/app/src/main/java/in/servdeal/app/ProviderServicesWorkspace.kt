package com.servdeal.app

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

@Composable
fun ProviderServicesWorkspace(vm: ServViewModel) {
    val auth = "Bearer ${vm.token ?: ""}"
    val scope = rememberCoroutineScope()
    var query by remember { mutableStateOf("") }
    var accountName by remember { mutableStateOf("") }
    var accountNumber by remember { mutableStateOf("") }
    var ifsc by remember { mutableStateOf("") }
    var upiId by remember { mutableStateOf("") }
    var travelRate by remember { mutableStateOf("0") }
    var globalLabour by remember { mutableStateOf("0") }
    var radius by remember { mutableStateOf("20") }
    var serviceFees by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    var labourFees by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    val selectedIds = remember { mutableStateListOf<String>() }

    LaunchedEffect(vm.providerProfile, vm.services) {
        val profile = vm.providerProfile ?: return@LaunchedEffect
        selectedIds.clear()
        selectedIds.addAll(profile.services.orEmpty().mapNotNull { it._id })
        val feeMap = mutableMapOf<String, String>()
        val labourMap = mutableMapOf<String, String>()
        profile.servicePricing.orEmpty().forEach { pricing ->
            val id = pricing.service.orEmpty()
            if (id.isNotBlank()) {
                feeMap[id] = pricing.serviceFee.toString()
                labourMap[id] = pricing.labourCharge.toString()
            }
        }
        serviceFees = feeMap
        labourFees = labourMap
        accountName = profile.bankDetails?.accountName.orEmpty()
        accountNumber = profile.bankDetails?.accountNumber.orEmpty()
        ifsc = profile.bankDetails?.ifsc.orEmpty()
        upiId = profile.bankDetails?.upiId.orEmpty()
        travelRate = (profile.travelRatePerKm ?: 0.0).toString()
        globalLabour = (profile.labourCharge ?: 0.0).toString()
        radius = (profile.serviceRadiusKm ?: 20.0).toInt().toString()
    }

    val filtered = vm.services.filter { (it.name ?: "").contains(query, ignoreCase = true) || (it.slug ?: "").contains(query, ignoreCase = true) }
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                Text("Provider services & pricing", fontSize = 21.sp, fontWeight = FontWeight.Bold, color = Color(0xFF10264A), modifier = Modifier.weight(1f))
                TextButton(onClick = { vm.loadServices(); vm.loadProviderProfile() }) { Text("Refresh", color = Color(0xFFFF7A00)) }
            }
            Text("Select only services you can deliver. Customer availability and booking use this same active catalogue.", color = Color.Gray, fontSize = 12.sp)
            OutlinedTextField(query, { query = it }, label = { Text("Search 70+ services") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Text("Selected: ${selectedIds.size}", color = Color(0xFFFF7A00), fontWeight = FontWeight.Bold)
        }
        items(filtered) { service ->
            val id = service._id ?: return@items
            val checked = id in selectedIds
            Card(colors = CardDefaults.cardColors(containerColor = if (checked) Color(0xFFFFF4EA) else Color.White)) {
                Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                        Checkbox(checked = checked, onCheckedChange = { value ->
                            if (value) {
                                selectedIds.add(id)
                                serviceFees = serviceFees + (id to (serviceFees[id] ?: (service.basePrice ?: 0.0).toString()))
                                labourFees = labourFees + (id to (labourFees[id] ?: globalLabour))
                            } else selectedIds.remove(id)
                        })
                        Column(Modifier.weight(1f)) {
                            Text(service.name ?: "Service", color = Color(0xFF10264A), fontWeight = FontWeight.SemiBold)
                            Text(service.slug ?: "", color = Color.Gray, fontSize = 10.sp)
                        }
                        Text(if (checked) "Selected" else "Add", color = Color(0xFFFF7A00), fontSize = 11.sp)
                    }
                    if (checked) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = serviceFees[id] ?: "",
                                onValueChange = { serviceFees = serviceFees + (id to it.filter { ch -> ch.isDigit() || ch == '.' }.take(9)) },
                                label = { Text("Service fee ₹") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = labourFees[id] ?: "",
                                onValueChange = { labourFees = labourFees + (id to it.filter { ch -> ch.isDigit() || ch == '.' }.take(9)) },
                                label = { Text("Labour ₹") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Travel & service radius", fontWeight = FontWeight.Bold, color = Color(0xFF10264A))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(travelRate, { travelRate = it.filter { ch -> ch.isDigit() || ch == '.' }.take(7) }, label = { Text("Travel ₹ / km") }, singleLine = true, modifier = Modifier.weight(1f))
                        OutlinedTextField(radius, { radius = it.filter(Char::isDigit).take(2) }, label = { Text("Radius (1–20 km)") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                    OutlinedTextField(globalLabour, { globalLabour = it.filter { ch -> ch.isDigit() || ch == '.' }.take(9) }, label = { Text("Default labour charge ₹") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            }
        }
        item {
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Payout bank / UPI details", fontWeight = FontWeight.Bold, color = Color(0xFF10264A))
                    Text("Account number is masked when loaded. Leaving the masked value unchanged preserves the saved account.", color = Color.Gray, fontSize = 11.sp)
                    OutlinedTextField(accountName, { accountName = it }, label = { Text("Account holder name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(accountNumber, { accountNumber = it.filter { ch -> ch.isDigit() || ch == '•' }.take(18) }, label = { Text("Account number") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(ifsc, { ifsc = it.uppercase().take(11) }, label = { Text("IFSC code") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(upiId, { upiId = it.take(80) }, label = { Text("UPI ID (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            }
        }
        item {
            Button(
                onClick = { scope.launch {
                    try {
                        val selected = vm.services.filter { it._id != null && it._id in selectedIds }
                        val pricing = selected.map { service ->
                            val id = service._id.orEmpty()
                            mapOf(
                                "serviceId" to id,
                                "serviceFee" to (serviceFees[id]?.toDoubleOrNull() ?: service.basePrice ?: 0.0),
                                "labourCharge" to (labourFees[id]?.toDoubleOrNull() ?: globalLabour.toDoubleOrNull() ?: 0.0)
                            )
                        }
                        val payload = mutableMapOf<String, Any>(
                            "services" to selected.mapNotNull { it.slug },
                            "servicePricing" to pricing,
                            "travelRatePerKm" to (travelRate.toDoubleOrNull() ?: 0.0),
                            "labourCharge" to (globalLabour.toDoubleOrNull() ?: 0.0),
                            "serviceRadiusKm" to (radius.toIntOrNull() ?: 20)
                        )
                        val hasBankData = accountName.isNotBlank() || accountNumber.isNotBlank() || ifsc.isNotBlank() || upiId.isNotBlank()
                        if (hasBankData) {
                            payload["bankDetails"] = mapOf(
                                "accountName" to accountName.trim(),
                                "accountNumber" to accountNumber.trim(),
                                "ifsc" to ifsc.trim(),
                                "upiId" to upiId.trim()
                            )
                        }
                        Api.client.updateProvider(auth, payload)
                        vm.loadProviderProfile()
                        vm.message = "Provider services, pricing and payout details saved."
                    } catch (e: Exception) { vm.message = e.message ?: "Could not save provider settings." }
                } },
                enabled = selectedIds.all { (serviceFees[it]?.toDoubleOrNull() ?: 0.0) >= 0 && (labourFees[it]?.toDoubleOrNull() ?: 0.0) >= 0 } && (radius.toIntOrNull()?.let { it in 1..20 } == true) && (travelRate.toDoubleOrNull()?.let { it in 0.0..1000.0 } == true),
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFF7A00))
            ) { Text("Save provider settings") }
            if (vm.message.isNotBlank()) Text(vm.message, color = Color(0xFFFF7A00), fontSize = 12.sp)
        }
    }
}
