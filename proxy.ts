import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

const isPublicRoute = createRouteMatcher([
    '/',
    '/login(.*)',
    '/signup(.*)',
    '/forgot-password(.*)',
    '/sso-callback(.*)',
    '/calculator(.*)',
    // API handlers check the user themselves and answer 401 instead of redirecting to /login
    '/api/(.*)',
    '/manifest.webmanifest',
])

export default clerkMiddleware(async (auth, request) => {
    if (!isPublicRoute(request)) {
        await auth.protect({
            unauthenticatedUrl: new URL('/login', request.url).toString(),
        })
    }
})

export const config = {
    matcher: [
        // Skip Next.js internals and all static files, unless found in search params.
        // The status page is skipped as well: it has to work when accounts do not.
        '/((?!_next|status$|api/status$|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|wasm|txt|xml)).*)',
    ],
}
