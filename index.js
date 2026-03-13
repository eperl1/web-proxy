const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.static('public'));
app.use(express.json());

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Asset proxy for images, CSS, JS
app.get('/asset', async (req, res) => {
    const targetUrl = req.query.url;
    if (!targetUrl) return res.status(400).send('URL required');

    try {
        const response = await fetch(targetUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': '*/*'
            }
        });
        const contentType = response.headers.get('content-type') || 'application/octet-stream';
        const buffer = await response.arrayBuffer();
        res.set('Content-Type', contentType);
        res.set('Cache-Control', 'public, max-age=86400');
        res.send(Buffer.from(buffer));
    } catch (error) {
        res.status(500).send('Failed to load asset');
    }
});

// Main browse endpoint
app.get('/browse', async (req, res) => {
    const targetUrl = req.query.url;
    if (!targetUrl) return res.redirect('/');

    try {
        const url = new URL(targetUrl);
        const baseUrl = `${url.protocol}//${url.host}`;
        
        const response = await fetch(targetUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.5'
            },
            redirect: 'follow'
        });

        const contentType = response.headers.get('content-type') || 'text/html';
        
        // Non-HTML content - serve directly
        if (!contentType.includes('text/html')) {
            const buffer = await response.arrayBuffer();
            res.set('Content-Type', contentType);
            res.send(Buffer.from(buffer));
            return;
        }

        let body = await response.text();
        
        // Rewrite URLs to go through proxy
        // Handle href attributes
        body = body.replace(/href=(["'])(?!\/\/|https?:|javascript:|mailto:|#|data:)\//g, `href=$1/browse?url=${encodeURIComponent(baseUrl)}/`);
        body = body.replace(/href=(["'])(?!\/\/|https?:|javascript:|mailto:|#|data:|\/)([^"']+)/g, (match, quote, path) => {
            return `href=${quote}/browse?url=${encodeURIComponent(baseUrl + '/' + path)}`;
        });
        body = body.replace(/href=(["'])(https?:\/\/[^"']+)/g, (match, quote, fullUrl) => {
            return `href=${quote}/browse?url=${encodeURIComponent(fullUrl)}`;
        });
        body = body.replace(/href=(["'])\/\/([^"']+)/g, (match, quote, path) => {
            return `href=${quote}/browse?url=${encodeURIComponent('https://' + path)}`;
        });
        
        // Handle src attributes
        body = body.replace(/src=(["'])(?!\/\/|https?:|data:)\//g, `src=$1/asset?url=${encodeURIComponent(baseUrl)}/`);
        body = body.replace(/src=(["'])(?!\/\/|https?:|data:|\/)([^"']+)/g, (match, quote, path) => {
            return `src=${quote}/asset?url=${encodeURIComponent(baseUrl + '/' + path)}`;
        });
        body = body.replace(/src=(["'])(https?:\/\/[^"']+)/g, (match, quote, fullUrl) => {
            return `src=${quote}/asset?url=${encodeURIComponent(fullUrl)}`;
        });
        body = body.replace(/src=(["'])\/\/([^"']+)/g, (match, quote, path) => {
            return `src=${quote}/asset?url=${encodeURIComponent('https://' + path)}`;
        });
        
        // Handle action attributes (forms)
        body = body.replace(/action=(["'])(?!\/\/|https?:)\//g, `action=$1/browse?url=${encodeURIComponent(baseUrl)}/`);
        body = body.replace(/action=(["'])(https?:\/\/[^"']+)/g, (match, quote, fullUrl) => {
            return `action=${quote}/browse?url=${encodeURIComponent(fullUrl)}`;
        });

        // Inject toolbar
        const toolbar = `
        <div id="proxy-toolbar" style="position:fixed;top:0;left:0;right:0;background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);color:white;padding:10px 15px;display:flex;align-items:center;gap:10px;z-index:2147483647;font-family:Arial,sans-serif;box-shadow:0 2px 15px rgba(0,0,0,0.3);">
            <a href="/" style="color:white;text-decoration:none;background:rgba(255,255,255,0.2);padding:8px 14px;border-radius:6px;font-size:14px;font-weight:bold;">🏠 Home</a>
            <input type="text" id="proxy-url-input" value="${targetUrl}" style="flex:1;padding:10px 14px;border:none;border-radius:6px;font-size:14px;background:rgba(255,255,255,0.95);color:#333;" placeholder="Enter URL...">
            <button onclick="window.location.href='/browse?url='+encodeURIComponent(document.getElementById('proxy-url-input').value)" style="padding:10px 20px;background:rgba(255,255,255,0.25);color:white;border:2px solid rgba(255,255,255,0.5);border-radius:6px;cursor:pointer;font-size:14px;font-weight:bold;">Go →</button>
        </div>
        <script>document.getElementById('proxy-url-input').addEventListener('keypress',function(e){if(e.key==='Enter')window.location.href='/browse?url='+encodeURIComponent(this.value);});</script>
        <div style="height:60px;"></div>
        `;
        
        if (body.includes('<body')) {
            body = body.replace(/(<body[^>]*>)/i, '$1' + toolbar);
        } else {
            body = toolbar + body;
        }
        
        res.set('Content-Type', 'text/html; charset=utf-8');
        res.send(body);
    } catch (error) {
        console.error('Error:', error.message);
        res.send(`
            <!DOCTYPE html>
            <html>
            <head><title>Proxy Error</title></head>
            <body style="font-family:Arial;padding:50px;text-align:center;background:linear-gradient(135deg,#667eea,#764ba2);min-height:100vh;margin:0;display:flex;align-items:center;justify-content:center;">
                <div style="background:white;padding:40px;border-radius:15px;box-shadow:0 10px 40px rgba(0,0,0,0.2);max-width:500px;">
                    <h1 style="color:#e74c3c;">⚠️ Error Loading Page</h1>
                    <p style="color:#666;">Could not load: <strong>${targetUrl}</strong></p>
                    <p style="color:#999;font-size:14px;">${error.message}</p>
                    <a href="/" style="display:inline-block;margin-top:20px;padding:12px 24px;background:linear-gradient(135deg,#667eea,#764ba2);color:white;text-decoration:none;border-radius:8px;">Go Home</a>
                </div>
            </body>
            </html>
        `);
    }
});

app.listen(PORT, () => {
    console.log(`Web Proxy Server running on port ${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
});
