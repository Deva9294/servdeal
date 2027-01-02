# ServDeal Deployment Guide

## Production hosting

ServDeal production hosting is **Render only**.

- Frontend: https://servdeal-frontend.onrender.com
- Backend: https://servdeal-backend.onrender.com
- Production domain: https://servdeal.in
- Git repository: https://github.com/Deva9294/servdeal

Do not configure Vercel or add Vercel deployment hooks. GitHub Actions performs validation and Render deploy hooks are used for automated deployments when configured. Render services are also connected to the GitHub repository for deploy-on-push.

## Render service configuration

- Frontend root directory: `frontend`
- Backend root directory: `backend`
- Production branch: `main`
- Node.js: 20
- Frontend build: `npm ci && npm run build`
- Frontend start: `npm start`
- Backend build/start commands: use the configured Render service settings and the backend package scripts.
- Keep secrets in Render environment variables; never commit credentials to this repository.

## Deployment checklist

1. Confirm GitHub Actions lint/build and security checks pass.
2. Merge the reviewed change into `main`.
3. Confirm the expected Render frontend/backend deploy starts.
4. Wait for Render status `live`.
5. Check frontend at https://servdeal.in.
6. Check backend health at https://servdeal-backend.onrender.com/api/v1/health.
7. Run customer, provider, worker and admin smoke tests after deployment.

## Environment and integrations

Production credentials are managed in the Render Dashboard. Verify the configured values for MongoDB, JWT/session authentication, PayU, email/OTP, SMS, Cloudinary, CORS, and frontend API/socket URLs before changing production integrations.

Never print or commit secret values. Use PayU test mode for payment-flow validation; do not run real-money tests without explicit authorization.

## Operational rules

- Render is the only supported deployment platform for ServDeal.
- Keep the custom domain and DNS pointed to Render.
- Do not remove or rotate production environment variables as part of routine UI changes.
- Do not mark a release complete until Render reports the relevant deploy as live and health checks pass.
