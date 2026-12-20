# ServDeal Google Sign-In Setup

Google sign-in uses Google Identity Services in the browser and verifies the returned ID token on the ServDeal API before creating a session.

## Google Cloud configuration

1. In Google Cloud Console, create or select a project.
2. Configure the OAuth consent screen and publish/test it for the intended users.
3. Create an OAuth Client ID with application type **Web application**.
4. Add these authorized JavaScript origins:
   - `https://servdeal.in`
   - `https://servdeal-frontend.onrender.com`
   - Add any local development origin only while testing locally.
5. Use the same Web Client ID in both Render services.

## Render environment variables

**Frontend service (build-time):**
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID` = Google Web Client ID

**Backend service (runtime):**
- `GOOGLE_CLIENT_ID` = the same Google Web Client ID

Redeploy the frontend after setting its variable because Next.js embeds public environment variables during build. Restart/redeploy the backend after setting its variable.

## Account and role behavior

- Existing accounts are matched by the verified Google email and linked to the Google subject ID without changing their existing role, wallet, provider data, or bookings.
- New accounts must provide a valid Indian mobile number and choose Customer, Provider, Worker, Employee, or Employer.
- New Provider accounts still begin in pending verification; Google sign-in does not bypass KYC or admin approval.
- Google sign-in never grants admin or superadmin privileges.
- If the Google Client ID is not configured, email/password and OTP login remain available.

Do not place a Google Client Secret in frontend variables. This integration uses a Web Client ID only.
