const express = require('express');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS for all routes
app.use(cors());

// Serve static files (for the web interface)
app.use(express.static('public'));

// Parse JSON bodies
app.use(express.json());

// Home page with proxy interface
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Proxy endpoint - fetches the requested URL and returns the content
app.get('/proxy', async (req, res) => {
    const targetUrl = req.query.url;
    
    if (!targetUrl) {
        return res.status(400).json({ error: 'URL parameter is required' });
    }

    try {
        // Validate URL
        const url = new URL(targetUrl);
        
        // Fetch the target URL
        const response = await fetch(targetUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
        });

        const contentType = response.headers.get('content-type');
        
        // Set appropriate headers
        res.set('Content-Type', contentType || 'text/html');
        res.set('Access-Control-Allow-Origin', '*');

        // Get the response body
        const body = await response.text();
        
        // Rewrite relative URLs to absolute URLs
        const baseUrl = `${url.protocol}//${url.host}`;
        let modifiedBody = body;
        
        // Rewrite href and src attributes to go through proxy
        modifiedBody = modifiedBody.replace(/(href|src)="\//g, `$1="${baseUrl}/`);
        modifiedBody = modifiedBody.replace(/(href|src)="(?!http|data:|javascript:|#|\/\/)/g, `$1="${baseUrl}/`);
        
        res.send(modifiedBody);
    } catch (error) {
        console.error('Proxy error:', error.message);
        res.status(500).json({ error: 'Failed to fetch the URL: ' + error.message });
    }
});

// Iframe-based proxy (loads site in iframe)
app.get('/browse', (req, res) => {
    const targetUrl = req.query.url;
    
    if (!targetUrl) {
        return res.redirect('/');
    }

    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Web Proxy - Browsing</title>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body { font-family: Arial, sans-serif; }
                .toolbar {
                    background: #333;
                    color: white;
                    padding: 10px;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                }
                .toolbar input {
                    flex: 1;
                    padding: 8px;
                    border: none;
                    border-radius: 4px;
                }
                .toolbar button {
                    padding: 8px 16px;
                    background: #4CAF50;
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                }
                .toolbar a {
                    color: white;
                    text-decoration: none;
                    padding: 8px 16px;
                    background: #666;
                    border-radius: 4px;
                }
                iframe {
                    width: 100%;
                    height: calc(100vh - 50px);
                    border: none;
                }
            </style>
        </head>
        <body>
            <div class="toolbar">
                <a href="/">Home</a>
                <input type="text" id="urlInput" value="${targetUrl}" placeholder="Enter URL...">
                <button onclick="navigate()">Go</button>
            </div>
            <iframe src="/proxy?url=${encodeURIComponent(targetUrl)}" sandbox="allow-scripts allow-same-origin allow-forms"></iframe>
            <script>
                function navigate() {
                    const url = document.getElementById('urlInput').value;
                    window.location.href = '/browse?url=' + encodeURIComponent(url);
                }
                document.getElementById('urlInput').addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') navigate();
                });
            </script>
        </body>
        </html>
    `);
});

app.listen(PORT, () => {
    console.log(`Web Proxy Server running on port ${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
});
