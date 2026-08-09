// Keep CACHE_VERSION in sync with public/VERSION so that every deploy starts
// from a clean cache instead of serving the previous build forever.
const CACHE_VERSION = '0.3.0';
const CACHE_NAME = `whereismy-v${CACHE_VERSION}`;
const CACHE_DURATION = 60 * 1000; // 1 minute in milliseconds
const CACHE_TIME_HEADER = 'sw-cache-time';

// Paths are relative to the service worker scope. Absolute paths ('/app.js')
// only resolve when the app is served from the domain root, which breaks the
// install step as soon as it is deployed under a sub path such as
// /WhereIsMy/public/.
const urlsToCache = [
    './',
    './index.html',
    './app.js',
    './styles.css',
    './manifest.json',
    './repositories/PhotoRepository.js',
    './adapters/PositionAdapter.js',
    './adapters/CameraAdapter.js'
];

// Stamps the response with the time it was cached, so that the freshness check
// in the fetch handler works for precached and runtime cached entries alike.
async function withCacheTime(response) {
    const headers = new Headers(response.headers);
    headers.set(CACHE_TIME_HEADER, Date.now().toString());

    return new Response(await response.blob(), {
        status: response.status,
        statusText: response.statusText,
        headers: headers
    });
}

function isFresh(response) {
    const cachedTime = response.headers.get(CACHE_TIME_HEADER);
    return Boolean(cachedTime) && Date.now() - parseInt(cachedTime, 10) < CACHE_DURATION;
}

async function precache() {
    const cache = await caches.open(CACHE_NAME);

    // Cache each file on its own. cache.addAll() is all-or-nothing, so a single
    // missing file would abort the install and leave the app without a service
    // worker at all.
    const results = await Promise.allSettled(urlsToCache.map(async url => {
        const response = await fetch(url, { cache: 'reload' });
        if (!response.ok) {
            throw new Error(`${url} responded with ${response.status}`);
        }
        await cache.put(url, await withCacheTime(response));
    }));

    results.forEach((result, index) => {
        if (result.status === 'rejected') {
            console.warn('Could not precache', urlsToCache[index], result.reason);
        }
    });
}

async function handleFetch(request) {
    const cached = await caches.match(request, { cacheName: CACHE_NAME });
    if (cached && isFresh(cached)) {
        return cached;
    }

    try {
        const response = await fetch(request);

        if (response && response.status === 200 && response.type === 'basic') {
            const stamped = await withCacheTime(response);
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, stamped.clone());
            return stamped;
        }

        return response;
    } catch (error) {
        // Offline: a stale cache entry is far better than a network error page.
        if (cached) {
            return cached;
        }
        throw error;
    }
}

self.addEventListener('install', event => {
    event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') {
        return;
    }

    event.respondWith(handleFetch(event.request));
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(cacheNames => Promise.all(
                cacheNames
                    .filter(cacheName => cacheName !== CACHE_NAME)
                    .map(cacheName => {
                        console.log('Deleting old cache:', cacheName);
                        return caches.delete(cacheName);
                    })
            ))
            .then(() => self.clients.claim())
    );
});
