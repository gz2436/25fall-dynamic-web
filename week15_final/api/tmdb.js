
export default async function handler(request, response) {
    const { method, query } = request;

    // 1. Authenticate
    const apiKey = process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY;
    if (!apiKey) {
        return response.status(500).json({ error: 'Server misconfiguration: API Key missing' });
    }

    if (method !== 'GET') {
        return response.status(405).json({ error: 'Method Not Allowed' });
    }

    // 2. Parse Endpoint & Params
    const { endpoint, ...queryParams } = query;
    if (!endpoint) {
        return response.status(400).json({ error: 'Missing endpoint parameter' });
    }

    // Security: Validate Endpoint
    // Must start with /, no double dots
    if (!endpoint.startsWith('/') || endpoint.includes('..')) {
        return response.status(403).json({ error: 'Invalid Endpoint' });
    }

    // 3. Fetch TMDB. Vercel's CDN caches each response for an hour (s-maxage).
    // This is the critical path. If this fails, we error.
    try {
        const url = `https://api.themoviedb.org/3${endpoint}`;
        const searchParams = new URLSearchParams(queryParams);
        searchParams.append('api_key', apiKey);

        const tmdbRes = await fetch(`${url}?${searchParams.toString()}`, {
            headers: { 'Content-Type': 'application/json' }
        });

        if (!tmdbRes.ok) {
            return response.status(tmdbRes.status).json({ error: 'TMDB API Error' });
        }

        const data = await tmdbRes.json();

        response.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
        return response.status(200).json(data);

    } catch (error) {
        console.error('Proxy Error:', error);
        return response.status(500).json({ error: 'Internal Server Error', details: error.message });
    }
}
