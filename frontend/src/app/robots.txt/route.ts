const ROBOTS = `User-Agent: *
Allow: /
Disallow: /admin/
Disallow: /dashboard/
Disallow: /provider/
Disallow: /worker/
Disallow: /employee/
Disallow: /employer/dashboard/
Disallow: /login
Disallow: /register
Disallow: /otp
Disallow: /verify-email
Disallow: /forgot-password
Disallow: /reset-password
Disallow: /api/

Host: https://servdeal.in
Sitemap: https://servdeal.in/sitemap.xml
`;

export function GET() {
  return new Response(ROBOTS, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
}
