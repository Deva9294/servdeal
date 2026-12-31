package com.servdeal.app

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

private val RoleOrange = Color(0xFFFF7A00)
private val RoleNavy = Color(0xFF10264A)

@Composable
fun WorkerWorkspace(vm: ServViewModel, context: Context, tab: Int, onRequestLocation: () -> Unit) {
    val auth = "Bearer ${vm.token ?: ""}"
    val scope = rememberCoroutineScope()
    var jobs by remember { mutableStateOf<List<JobPostDto>>(emptyList()) }
    var applications by remember { mutableStateOf<List<JobPostDto>>(emptyList()) }
    var profile by remember { mutableStateOf<WorkerProfileDto?>(null) }
    var skills by remember { mutableStateOf<List<SkillDto>>(emptyList()) }
    val selectedSkills = remember { mutableStateListOf<String>() }
    var experience by remember { mutableStateOf("0") }
    var dailyWage by remember { mutableStateOf("500") }
    var monthlySalary by remember { mutableStateOf("12000") }
    var availability by remember { mutableStateOf("daily") }
    var radius by remember { mutableStateOf("10") }

    LaunchedEffect(vm.token, tab) {
        if (vm.token.isNullOrBlank()) return@LaunchedEffect
        try { profile = Api.client.workerProfile(auth).worker } catch (_: Exception) { profile = null }
        if (tab == 0) try { val loc = vm.customerLocation; jobs = if (loc != null) Api.client.listJobs(loc.first, loc.second, 20).jobs ?: emptyList() else Api.client.listJobs().jobs ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Could not load jobs" }
        if (tab == 1) try { applications = Api.client.workerApplications(auth).applications ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Could not load applications" }
        if (tab == 2 && profile == null) try { skills = Api.client.skills().skills ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Could not load master skills" }
    }

    when (tab) {
        0 -> {
            Column(Modifier.fillMaxSize().padding(16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Find local jobs", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = { scope.launch { try { jobs = Api.client.listJobs().jobs ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Refresh failed" } } }) { Text("Refresh", color = RoleOrange) }
                }
                Text("Open opportunities from ServDeal employers", color = Color.Gray, fontSize = 12.sp)
                OutlinedButton(onClick = { val loc = vm.customerLocation; if (loc == null) onRequestLocation() else scope.launch { try { jobs = Api.client.listJobs(loc.first, loc.second, 20).jobs ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Nearby search failed" } } }, modifier = Modifier.fillMaxWidth()) { Text(if (vm.customerLocation == null) "Use GPS to find jobs within 20 km" else "Refresh jobs within 20 km") }
                if (jobs.isEmpty()) Text("No open jobs are available right now.", color = Color.Gray, modifier = Modifier.padding(top = 20.dp))
                LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(jobs) { job ->
                        Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                Text(job.title ?: "Job opportunity", fontWeight = FontWeight.Bold, color = RoleNavy)
                                Text(job.employer?.companyName ?: "ServDeal employer", color = Color.Gray, fontSize = 12.sp)
                                Text("${job.city ?: "Location not specified"} · ${job.workType ?: "Work"} · ${job.paymentType ?: "Payment"}", color = Color.Gray, fontSize = 12.sp)
                                Text("Budget ₹${job.budgetMin ?: 0} – ₹${job.budgetMax ?: 0}", color = RoleOrange, fontWeight = FontWeight.Bold)
                                Text(job.description ?: "", color = Color.Gray, fontSize = 12.sp)
                                Button(
                                    onClick = { scope.launch { try { Api.client.applyToJob(auth, job._id.orEmpty()); vm.message = "Application submitted."; applications = Api.client.workerApplications(auth).applications ?: applications } catch (e: Exception) { vm.message = e.message ?: "Could not apply" } } },
                                    enabled = !job._id.isNullOrBlank() && job.status == "open",
                                    colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)
                                ) { Text("Apply for this job") }
                            }
                        }
                    }
                }
                if (vm.message.isNotBlank()) Text(vm.message, color = RoleOrange, fontSize = 12.sp)
            }
        }
        1 -> {
            Column(Modifier.fillMaxSize().padding(16.dp)) {
                Text("My applications", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
                Spacer(Modifier.height(10.dp))
                if (applications.isEmpty()) Text("You have not applied for any jobs yet.", color = Color.Gray)
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(applications) { job ->
                        Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Column(Modifier.fillMaxWidth().padding(14.dp)) {
                                Text(job.title ?: "Job application", color = RoleNavy, fontWeight = FontWeight.Bold)
                                Text("${job.city ?: "Location"} · ${job.status ?: "open"}", color = Color.Gray, fontSize = 12.sp)
                                Text(job.employer?.companyName ?: "Employer", color = Color.Gray, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
        else -> {
            Column(Modifier.fillMaxSize().padding(16.dp)) {
                Text("Worker profile", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
                Spacer(Modifier.height(10.dp))
                if (profile != null) {
                    Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Verification: ${profile?.verificationStatus ?: "pending"}", color = Color.Gray)
                            Text("Experience: ${profile?.experienceYears ?: 0} years", color = RoleNavy)
                            Text("Expected daily wage: ₹${profile?.expectedDailyWage ?: 0}", color = RoleNavy)
                            Text("Availability: ${profile?.availabilityType ?: "daily"}", color = RoleNavy)
                            Text("Working radius: ${profile?.workingRadiusKm ?: 10} km", color = RoleNavy)
                            Text(if (profile?.availableForWork == true) "Available for work" else "Not available", color = if (profile?.availableForWork == true) Color(0xFF16834A) else Color.Gray)
                            Button(onClick = { scope.launch { try { Api.client.toggleWorkerAvailability(auth); profile = Api.client.workerProfile(auth).worker } catch (e: Exception) { vm.message = e.message ?: "Could not update availability" } } }, colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)) { Text("Toggle availability") }
                        }
                    }
                } else {
                    Text("Create your worker profile to apply for jobs.", color = Color.Gray, fontSize = 12.sp)
                    OutlinedTextField(experience, { experience = it.filter(Char::isDigit).take(2) }, label = { Text("Experience (years)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(dailyWage, { dailyWage = it.filter(Char::isDigit).take(7) }, label = { Text("Expected daily wage (₹)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(monthlySalary, { monthlySalary = it.filter(Char::isDigit).take(8) }, label = { Text("Expected monthly salary (₹)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(radius, { radius = it.filter(Char::isDigit).take(3) }, label = { Text("Working radius (km)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Text("Availability type", fontWeight = FontWeight.SemiBold, color = RoleNavy)
                    Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        listOf("daily", "weekly", "monthly", "part-time", "full-time").forEach { value ->
                            FilterChip(selected = availability == value, onClick = { availability = value }, label = { Text(value) })
                        }
                    }
                    Text("Choose your skills", fontWeight = FontWeight.SemiBold, color = RoleNavy)
                    skills.take(40).forEach { skill ->
                        val id = skill._id ?: return@forEach
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = id in selectedSkills, onCheckedChange = { checked -> if (checked) selectedSkills.add(id) else selectedSkills.remove(id) })
                            Text(skill.name ?: "Skill", color = RoleNavy, fontSize = 13.sp)
                        }
                    }
                    OutlinedButton(onClick = {
                        val fine = context.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
                        val coarse = context.checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
                        if (fine || coarse) vm.captureCustomerLocation(context) else onRequestLocation()
                    }, modifier = Modifier.fillMaxWidth()) { Text(if (vm.customerLocation == null) "Allow GPS for worker registration" else "Refresh current GPS") }
                    Button(
                        onClick = {
                            val loc = vm.customerLocation
                            if (loc == null) { vm.message = "Capture GPS before registering."; onRequestLocation() }
                            else scope.launch {
                                try {
                                    Api.client.registerWorker(auth, mapOf(
                                        "skills" to selectedSkills.toList(),
                                        "experienceYears" to (experience.toIntOrNull() ?: 0),
                                        "expectedDailyWage" to (dailyWage.toDoubleOrNull() ?: 0.0),
                                        "expectedMonthlySalary" to (monthlySalary.toDoubleOrNull() ?: 0.0),
                                        "availabilityType" to availability,
                                        "workingRadiusKm" to (radius.toIntOrNull() ?: 10),
                                        "location" to mapOf("type" to "Point", "coordinates" to listOf(loc.second, loc.first))
                                    ))
                                    profile = Api.client.workerProfile(auth).worker
                                    vm.message = "Worker profile created. Verification may be required before matching."
                                } catch (e: Exception) { vm.message = e.message ?: "Worker registration failed" }
                            }
                        },
                        enabled = selectedSkills.isNotEmpty() && !vm.loading,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)
                    ) { Text("Create worker profile") }
                }
                if (vm.message.isNotBlank()) Text(vm.message, color = RoleOrange, fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun EmployerWorkspace(vm: ServViewModel, context: Context, tab: Int, onRequestLocation: () -> Unit) {
    val auth = "Bearer ${vm.token ?: ""}"
    val scope = rememberCoroutineScope()
    var profile by remember { mutableStateOf<EmployerProfileDto?>(null) }
    var jobs by remember { mutableStateOf<List<JobPostDto>>(emptyList()) }
    var companyName by remember { mutableStateOf("") }
    var employerType by remember { mutableStateOf("individual") }
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var workType by remember { mutableStateOf("daily") }
    var paymentType by remember { mutableStateOf("daily") }
    var minBudget by remember { mutableStateOf("500") }
    var maxBudget by remember { mutableStateOf("1000") }
    var workerCount by remember { mutableStateOf("1") }

    LaunchedEffect(vm.token, tab) {
        if (vm.token.isNullOrBlank()) return@LaunchedEffect
        try { profile = Api.client.employerProfile(auth).employer } catch (_: Exception) { profile = null }
        if (tab == 0) try { jobs = Api.client.myJobs(auth).jobs ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Could not load employer jobs" }
    }

    when (tab) {
        0 -> {
            Column(Modifier.fillMaxSize().padding(16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("My job posts", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
                    Spacer(Modifier.weight(1f))
                    TextButton(onClick = { scope.launch { try { jobs = Api.client.myJobs(auth).jobs ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Refresh failed" } } }) { Text("Refresh", color = RoleOrange) }
                }
                if (jobs.isEmpty()) Text("You have not posted any jobs yet.", color = Color.Gray)
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(jobs) { job ->
                        Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(job.title ?: "Job post", color = RoleNavy, fontWeight = FontWeight.Bold)
                                Text("${job.city ?: "Location"} · ${job.status ?: "open"}", color = Color.Gray, fontSize = 12.sp)
                                Text("Budget ₹${job.budgetMin ?: 0} – ₹${job.budgetMax ?: 0} · Applicants ${job.applicants?.size ?: 0}", color = RoleOrange, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
        1 -> {
            Column(Modifier.fillMaxSize().padding(16.dp)) {
                Text("Post a job", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
                if (profile == null) {
                    Text("Create an employer profile first in the Profile tab.", color = Color.Gray, fontSize = 12.sp)
                } else {
                    OutlinedTextField(title, { title = it }, label = { Text("Job title") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(description, { description = it }, label = { Text("Job description") }, modifier = Modifier.fillMaxWidth(), minLines = 3)
                    OutlinedTextField(city, { city = it }, label = { Text("City / location") }, modifier = Modifier.fillMaxWidth())
                    OutlinedButton(onClick = { val fine = context.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED; val coarse = context.checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED; if (fine || coarse) vm.captureCustomerLocation(context) else onRequestLocation() }, modifier = Modifier.fillMaxWidth()) { Text(if (vm.customerLocation == null) "Add GPS location for nearby worker matching" else "GPS location captured") }
                    OutlinedTextField(minBudget, { minBudget = it.filter(Char::isDigit) }, label = { Text("Minimum budget (₹)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(maxBudget, { maxBudget = it.filter(Char::isDigit) }, label = { Text("Maximum budget (₹)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(workerCount, { workerCount = it.filter(Char::isDigit).take(3) }, label = { Text("Workers needed") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Text("Work type", fontWeight = FontWeight.SemiBold, color = RoleNavy)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf("one-time", "daily", "contract", "full-time", "part-time", "urgent").forEach { value ->
                            FilterChip(selected = workType == value, onClick = { workType = value }, label = { Text(value) })
                        }
                    }
                    Text("Payment type", fontWeight = FontWeight.SemiBold, color = RoleNavy)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf("daily", "weekly", "monthly", "per-task", "hourly").forEach { value ->
                            FilterChip(selected = paymentType == value, onClick = { paymentType = value }, label = { Text(value) })
                        }
                    }
                    if (vm.customerLocation == null) Text("GPS location is required so workers can discover this job within the nearby search radius.", color = Color.Gray, fontSize = 11.sp)
                    Button(
                        onClick = { scope.launch {
                            try {
                                val payload = mutableMapOf<String, Any>(
                                    "title" to title.trim(), "description" to description.trim(), "city" to city.trim(),
                                    "workType" to workType, "paymentType" to paymentType,
                                    "budgetMin" to (minBudget.toDoubleOrNull() ?: 0.0),
                                    "budgetMax" to (maxBudget.toDoubleOrNull() ?: 0.0),
                                    "workerCount" to (workerCount.toIntOrNull() ?: 1)
                                )
                                vm.customerLocation?.let { loc -> payload["location"] = mapOf("type" to "Point", "coordinates" to listOf(loc.second, loc.first)) }
                                Api.client.createJob(auth, payload)
                                vm.message = "Job posted successfully."
                                title = ""; description = ""; city = ""
                                jobs = Api.client.myJobs(auth).jobs ?: jobs
                            } catch (e: Exception) { vm.message = e.message ?: "Could not post job" }
                        } },
                        enabled = title.isNotBlank() && city.isNotBlank() && profile != null && vm.customerLocation != null,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)
                    ) { Text("Publish job") }
                }
                if (vm.message.isNotBlank()) Text(vm.message, color = RoleOrange, fontSize = 12.sp)
            }
        }
        else -> {
            Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Employer profile", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
                if (profile != null) {
                    Text(profile?.companyName ?: "Employer", fontWeight = FontWeight.Bold, color = RoleNavy)
                    Text("Type: ${profile?.employerType ?: "individual"} · Verification: ${profile?.verificationStatus ?: "pending"}", color = Color.Gray)
                } else {
                    OutlinedTextField(companyName, { companyName = it }, label = { Text("Company / employer name") }, modifier = Modifier.fillMaxWidth())
                    Text("Employer type", fontWeight = FontWeight.SemiBold, color = RoleNavy)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        listOf("individual", "business", "contractor", "industry").forEach { value ->
                            FilterChip(selected = employerType == value, onClick = { employerType = value }, label = { Text(value) })
                        }
                    }
                    Button(onClick = { scope.launch {
                        try {
                            Api.client.registerEmployer(auth, mapOf("companyName" to companyName.trim(), "employerType" to employerType))
                            profile = Api.client.employerProfile(auth).employer
                            vm.message = "Employer profile created."
                        } catch (e: Exception) { vm.message = e.message ?: "Employer registration failed" }
                    } }, enabled = companyName.isNotBlank(), modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)) { Text("Create employer profile") }
                }
                if (vm.message.isNotBlank()) Text(vm.message, color = RoleOrange, fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun ProviderPayoutWorkspace(vm: ServViewModel) {
    val auth = "Bearer ${vm.token ?: ""}"
    val scope = rememberCoroutineScope()
    var payouts by remember { mutableStateOf<List<ProviderPayoutDto>>(emptyList()) }
    var amount by remember { mutableStateOf("") }
    var method by remember { mutableStateOf("bank") }
    var balance by remember { mutableStateOf(0.0) }

    LaunchedEffect(vm.token) {
        if (!vm.token.isNullOrBlank()) {
            try {
                val result = Api.client.myProviderPayouts(auth).data
                payouts = result?.payouts ?: emptyList()
                balance = result?.wallet?.balance ?: 0.0
            } catch (e: Exception) { vm.message = e.message ?: "Could not load payout details" }
        }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Text("Provider payouts", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
            Text("Available wallet balance: ₹${"%.2f".format(balance)}", color = RoleOrange, fontWeight = FontWeight.Bold)
            OutlinedTextField(amount, { amount = it.filter(Char::isDigit).take(8) }, label = { Text("Payout amount (₹)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(verticalAlignment = Alignment.CenterVertically) {
                RadioButton(selected = method == "bank", onClick = { method = "bank" }); Text("Bank")
                Spacer(Modifier.width(12.dp))
                RadioButton(selected = method == "upi", onClick = { method = "upi" }); Text("UPI")
            }
            Button(
                onClick = { scope.launch {
                    try {
                        Api.client.requestProviderPayout(auth, mapOf("amount" to (amount.toDoubleOrNull() ?: 0.0), "method" to method))
                        vm.message = "Payout request submitted for Admin review."
                        amount = ""
                        val result = Api.client.myProviderPayouts(auth).data
                        payouts = result?.payouts ?: payouts
                        balance = result?.wallet?.balance ?: balance
                    } catch (e: Exception) { vm.message = e.message ?: "Payout request failed. Check your bank/UPI details." }
                } },
                enabled = (amount.toDoubleOrNull()?.let { it >= 1 && it <= balance } == true),
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)
            ) { Text("Request payout") }
            Text("Your bank or UPI destination must already be verified in your provider profile. The request remains pending until Admin records the actual UTR.", color = Color.Gray, fontSize = 11.sp)
            if (vm.message.isNotBlank()) Text(vm.message, color = RoleOrange, fontSize = 12.sp)
            Text("Payout history", fontWeight = FontWeight.Bold, color = RoleNavy, fontSize = 18.sp)
        }
        items(payouts) { payout ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(payout.payoutId ?: "Payout", color = RoleNavy, fontWeight = FontWeight.Bold)
                    Text("₹${"%.2f".format(payout.amount)} · ${payout.status ?: "pending"} · ${payout.payoutMethod ?: "bank"}", color = RoleOrange)
                    Text(payout.requestedAt?.take(10) ?: "", color = Color.Gray, fontSize = 11.sp)
                    payout.rejectionReason?.let { Text("Reason: $it", color = Color(0xFFB42318), fontSize = 12.sp) }
                }
            }
        }
    }
}

@Composable
fun AdminWorkspace(vm: ServViewModel, tab: Int) {
    val auth = "Bearer ${vm.token ?: ""}"
    val scope = rememberCoroutineScope()
    var stats by remember { mutableStateOf<AdminDashboardDto?>(null) }
    var payouts by remember { mutableStateOf<List<ProviderPayoutDto>>(emptyList()) }
    var selectedPayout by remember { mutableStateOf<String?>(null) }
    var refunds by remember { mutableStateOf<List<RefundDto>>(emptyList()) }
    var selectedRefund by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(vm.token, tab) {
        if (vm.token.isNullOrBlank()) return@LaunchedEffect
        if (tab == 0) try { stats = Api.client.adminDashboard(auth).data } catch (e: Exception) { vm.message = e.message ?: "Could not load admin dashboard" }
        if (tab == 1) try { payouts = Api.client.adminProviderPayouts(auth, "pending").data ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Could not load payout queue" }
        if (tab == 2) try { refunds = Api.client.getAdminRefunds(auth, "all").data ?: emptyList() } catch (e: Exception) { vm.message = e.message ?: "Could not load refund queue" }
    }
    if (tab == 0) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item { Text("Admin overview", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy) }
            val data = stats
            val metrics = listOf(
                "Users" to (data?.totalUsers ?: 0).toString(),
                "Providers" to (data?.totalProviders ?: 0).toString(),
                "Bookings" to (data?.totalBookings ?: 0).toString(),
                "Pending bookings" to (data?.pendingBookings ?: 0).toString(),
                "Pending verifications" to (data?.pendingVerifications ?: 0).toString(),
                "Completed" to (data?.completed ?: 0).toString(),
                "Cancelled" to (data?.cancelled ?: 0).toString(),
                "Total earnings" to "₹${"%.2f".format(data?.totalEarnings ?: 0.0)}",
                "Monthly revenue" to "₹${"%.2f".format(data?.monthlyRevenue ?: 0.0)}"
            )
            items(metrics) { metric ->
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(metric.first, color = Color.Gray, modifier = Modifier.weight(1f))
                        Text(metric.second, color = RoleNavy, fontWeight = FontWeight.Bold)
                    }
                }
            }
            item { TextButton(onClick = { scope.launch { try { stats = Api.client.adminDashboard(auth).data } catch (e: Exception) { vm.message = e.message ?: "Refresh failed" } } }) { Text("Refresh dashboard", color = RoleOrange) } }
        }
    } else if (tab == 1) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item {
                Text("Pending provider payouts", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
                Text("Release only after the actual bank/UPI transfer is completed and the UTR is available.", color = Color.Gray, fontSize = 12.sp)
            }
            items(payouts) { payout ->
                var reference by remember(payout._id) { mutableStateOf("") }
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(payout.payoutId ?: "Payout request", color = RoleNavy, fontWeight = FontWeight.Bold)
                        Text("${payout.user?.name ?: payout.provider?.shopName ?: "Provider"} · ₹${"%.2f".format(payout.amount)}", color = RoleOrange, fontWeight = FontWeight.Bold)
                        Text("Method: ${payout.payoutMethod ?: "bank"} · Requested: ${payout.requestedAt?.take(10) ?: ""}", color = Color.Gray, fontSize = 11.sp)
                        val last4 = payout.destination?.get("accountLast4")
                        if (!last4.isNullOrBlank()) Text("Bank account ending •••• $last4", color = Color.Gray, fontSize = 11.sp)
                        OutlinedTextField(reference, { reference = it }, label = { Text("Actual UTR / payment reference") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { scope.launch {
                                    try {
                                        Api.client.releaseProviderPayout(auth, payout._id.orEmpty(), mapOf("payoutReference" to reference.trim()))
                                        payouts = Api.client.adminProviderPayouts(auth, "pending").data ?: emptyList()
                                        reference = ""
                                        vm.message = "Payout marked released with reference."
                                    } catch (e: Exception) { vm.message = e.message ?: "Could not release payout" }
                                } },
                                enabled = reference.trim().length >= 4 && !payout._id.isNullOrBlank(),
                                colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)
                            ) { Text("Release") }
                            OutlinedButton(
                                onClick = { selectedPayout = payout._id },
                                enabled = !payout._id.isNullOrBlank()
                            ) { Text("Reject") }
                        }
                    }
                }
            }
            item { if (vm.message.isNotBlank()) Text(vm.message, color = RoleOrange, fontSize = 12.sp) }
        }
    } else {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item {
                Text("Customer refund requests", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
                Text("Approve or reject pending requests. Process only approved requests; processing credits the customer ServDeal wallet.", color = Color.Gray, fontSize = 12.sp)
            }
            items(refunds) { refund ->
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(refund.booking?.bookingId ?: "Refund request", color = RoleNavy, fontWeight = FontWeight.Bold)
                        Text("${refund.user?.name ?: "Customer"} · ₹${"%.2f".format(refund.amount)} · ${refund.status ?: "pending"}", color = RoleOrange, fontWeight = FontWeight.Bold)
                        Text(refund.booking?.service ?: "", color = Color.Gray, fontSize = 11.sp)
                        Text(refund.reason ?: "", color = Color.Gray, fontSize = 12.sp)
                        when (refund.status) {
                            "pending" -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = { scope.launch {
                                    try {
                                        Api.client.approveRefund(auth, refund._id.orEmpty())
                                        refunds = Api.client.getAdminRefunds(auth, "all").data ?: refunds
                                        vm.message = "Refund approved. Process it after review."
                                    } catch (e: Exception) { vm.message = e.message ?: "Could not approve refund" }
                                } }, enabled = !refund._id.isNullOrBlank(), colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)) { Text("Approve") }
                                OutlinedButton(onClick = { selectedRefund = refund._id }, enabled = !refund._id.isNullOrBlank()) { Text("Reject") }
                            }
                            "approved" -> Button(onClick = { scope.launch {
                                try {
                                    Api.client.processRefund(auth, refund._id.orEmpty())
                                    refunds = Api.client.getAdminRefunds(auth, "all").data ?: refunds
                                    vm.message = "Refund processed and credited to customer wallet."
                                } catch (e: Exception) { vm.message = e.message ?: "Could not process refund" }
                            } }, enabled = !refund._id.isNullOrBlank(), colors = ButtonDefaults.buttonColors(containerColor = RoleOrange)) { Text("Process wallet credit") }
                        }
                    }
                }
            }
            item { if (vm.message.isNotBlank()) Text(vm.message, color = RoleOrange, fontSize = 12.sp) }
        }
        if (selectedRefund != null) {
            var notes by remember(selectedRefund) { mutableStateOf("") }
            AlertDialog(
                onDismissRequest = { selectedRefund = null },
                title = { Text("Reject refund request") },
                text = { OutlinedTextField(notes, { notes = it }, label = { Text("Reason / notes") }, minLines = 2) },
                confirmButton = {
                    Button(onClick = { scope.launch {
                        try {
                            Api.client.rejectRefund(auth, selectedRefund.orEmpty(), mapOf("notes" to notes.trim()))
                            refunds = Api.client.getAdminRefunds(auth, "all").data ?: refunds
                            vm.message = "Refund rejected and reserved amount released."
                            selectedRefund = null
                        } catch (e: Exception) { vm.message = e.message ?: "Could not reject refund" }
                    } }, enabled = notes.trim().length >= 5) { Text("Confirm rejection") }
                },
                dismissButton = { TextButton(onClick = { selectedRefund = null }) { Text("Cancel") } }
            )
        }
    }

        if (selectedPayout != null) {
            var reason by remember(selectedPayout) { mutableStateOf("") }
            AlertDialog(
                onDismissRequest = { selectedPayout = null },
                title = { Text("Reject payout request") },
                text = { OutlinedTextField(reason, { reason = it }, label = { Text("Reason") }, minLines = 2) },
                confirmButton = {
                    Button(onClick = { scope.launch {
                        try {
                            Api.client.rejectProviderPayout(auth, selectedPayout.orEmpty(), mapOf("reason" to reason.trim()))
                            payouts = Api.client.adminProviderPayouts(auth, "pending").data ?: emptyList()
                            vm.message = "Payout request rejected and reservation returned."
                            selectedPayout = null
                        } catch (e: Exception) { vm.message = e.message ?: "Could not reject payout" }
                    } }, enabled = reason.trim().length >= 5) { Text("Confirm rejection") }
                },
                dismissButton = { TextButton(onClick = { selectedPayout = null }) { Text("Cancel") } }
            )
        }
    }

@Composable
fun EmployeeWorkspace(vm: ServViewModel) {
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Text("Employee Workspace", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = RoleNavy)
        Text("Browse ServDeal's active master service catalogue.", color = Color.Gray, fontSize = 12.sp)
        Spacer(Modifier.height(12.dp))
        Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
            Column(Modifier.fillMaxWidth().padding(14.dp)) {
                Text("Active services", color = Color.Gray, fontSize = 12.sp)
                Text(vm.services.size.toString(), color = RoleNavy, fontSize = 28.sp, fontWeight = FontWeight.Bold)
            }
        }
        Spacer(Modifier.height(12.dp))
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(vm.services) { service ->
                Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                    Column(Modifier.fillMaxWidth().padding(14.dp)) {
                        Text(service.name ?: "ServDeal service", color = RoleNavy, fontWeight = FontWeight.Bold)
                        Text(service.description ?: service.shortDescription ?: "Active service in the master catalogue.", color = Color.Gray, fontSize = 12.sp)
                        Text("Starting at ₹${service.basePrice ?: 0.0}", color = RoleOrange, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
        if (vm.services.isEmpty()) {
            Text("Service catalogue is loading or currently unavailable.", color = Color.Gray, modifier = Modifier.padding(top = 16.dp))
            TextButton(onClick = { vm.loadServices() }) { Text("Refresh catalogue", color = RoleOrange) }
        }
    }
}

