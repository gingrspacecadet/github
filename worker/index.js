import { getAssetFromKV, mapRequestToAsset } from '@cloudflare/kv-asset-handler';

addEventListener('fetch', event => {
  event.respondWith(handleEvent(event));
});

async function handleEvent(event) {
  const req = event.request;
  const url = new URL(req.url);

  // API routes handled here
  if (url.pathname.startsWith('/api/')) {
    return handleApi(url, req);
  }

  // Let kv-asset-handler serve files from the published site (public/)
  try {
    // Optional: map clean URLs (e.g., /docs -> /docs/index.html)
    const options = {
      mapRequestToAsset: req => {
        // allow the default behavior for files
        return mapRequestToAsset(req);
      }
    };
    const response = await getAssetFromKV(event, options);

    // Set caching headers as desired (example)
    const cacheControl = 'public, max-age=0, s-maxage=3600';
    response.headers.set('Cache-Control', cacheControl);
    return response;
  } catch (err) {
    // If asset not found, serve index.html (SPA fallback) or 404
    try {
      const fallbackRequest = new Request(new URL('/index.html', req.url).toString(), req);
      const asset = await getAssetFromKV(event, { mapRequestToAsset: () => fallbackRequest });
      asset.headers.set('Cache-Control', 'public, max-age=0, s-maxage=60');
      return asset;
    } catch (e) {
      return new Response('Not found', { status: 404 });
    }
  }
}

// Simple API router (in-memory demo data)
function handleApi(url, req) {
  const pathname = url.pathname;

  if (pathname === '/api/repos' && req.method === 'GET') {
    return new Response(JSON.stringify(getRepos()), jsonHeaders());
  }

  const fileMatch = pathname.match(/^\/api\/file\/(.+)$/);
  if (fileMatch && req.method === 'GET') {
    const id = decodeURIComponent(fileMatch[1]);
    const file = findFileById(id);
    if (!file) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: jsonHeaders() });
    return new Response(JSON.stringify(file), jsonHeaders());
  }

  return new Response(JSON.stringify({ error: 'API route not found' }), { status: 404, headers: jsonHeaders() });
}

function jsonHeaders() {
  return { 'Content-Type': 'application/json;charset=UTF-8' };
}

// Demo data (same as earlier starter)
const demoRepos = [
  {
    id: 'r1',
    name: 'hello-world',
    files: [
      { id: 'r1_readme', path: 'README.md', content: '# Hello World\n\nThis is a demo repository.\n\n- Try clicking files\n- Search repos' },
      { id: 'r1_index', path: 'index.js', content: 'console.log("Hello World")' }
    ]
  },
  {
    id: 'r2',
    name: 'docs',
    files: [
      { id: 'r2_readme', path: 'README.md', content: '# Docs\n\nProject documentation goes here.' },
      { id: 'r2_guide', path: 'guide.md', content: '## Guide\n\nSimple guide content.' }
    ]
  }
];

function getRepos() {
  return demoRepos.map(r => ({ id: r.id, name: r.name, files: r.files.map(f => ({ id: f.id, path: f.path })) }));
}

function findFileById(id) {
  for (const r of demoRepos) {
    const f = r.files.find(x => x.id === id);
    if (f) return { repo: r.name, path: f.path, content: f.content };
  }
  return null;
}
