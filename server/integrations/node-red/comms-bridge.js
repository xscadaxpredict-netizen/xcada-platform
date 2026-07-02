/**
 * comms-bridge.js — HTTP-based bridge for Node-RED comms
 *
 * Problem: Node-RED's /nodered/comms endpoint requires WebSockets, but the
 * AWS ALB in front of the platform-engine strips WebSocket upgrade headers.
 *
 * Solution: This module creates an HTTP-based bridge that:
 *   1. Connects to Node-RED's comms WebSocket INTERNALLY (localhost — no proxy)
 *   2. Exposes an SSE (Server-Sent Events) endpoint for server→client messages
 *   3. Exposes a POST endpoint for client→server messages
 *
 * The client-side override script (comms-override.js) makes the Node-RED editor
 * use these HTTP endpoints instead of WebSocket, so it works through any proxy.
 */

const WebSocket = require('ws');
const path = require('path');

let internalWs = null;
let sseClients = new Set();
let messageBuffer = [];
const MAX_BUFFER = 200;
let reconnectTimer = null;
let commsUrl = null;

function connectInternal() {
    if (internalWs && (internalWs.readyState === WebSocket.OPEN || internalWs.readyState === WebSocket.CONNECTING)) {
        return;
    }

    if (!commsUrl) return;

    try {
        internalWs = new WebSocket(commsUrl);

        internalWs.on('open', () => {
            console.log('[Comms Bridge] Connected to internal Node-RED comms WebSocket');
            if (reconnectTimer) {
                clearTimeout(reconnectTimer);
                reconnectTimer = null;
            }
            // Re-subscribe to all topics for reconnected clients
            if (internalWs.readyState === WebSocket.OPEN) {
                internalWs.send(JSON.stringify({ subscribe: '#' }));
            }
        });

        internalWs.on('message', (data) => {
            const msg = data.toString();
            // Buffer the message
            messageBuffer.push(msg);
            if (messageBuffer.length > MAX_BUFFER) {
                messageBuffer.shift();
            }
            // Send to all SSE clients
            for (const client of sseClients) {
                try {
                    client.write(`data: ${msg}\n\n`);
                } catch (e) {
                    sseClients.delete(client);
                }
            }
        });

        internalWs.on('close', () => {
            console.log('[Comms Bridge] Internal WebSocket closed, reconnecting in 2s...');
            internalWs = null;
            if (!reconnectTimer) {
                reconnectTimer = setTimeout(connectInternal, 2000);
            }
        });

        internalWs.on('error', (err) => {
            console.error('[Comms Bridge] Internal WebSocket error:', err.message);
            if (internalWs) {
                try { internalWs.close(); } catch (e) { /* ignore */ }
            }
            internalWs = null;
            if (!reconnectTimer) {
                reconnectTimer = setTimeout(connectInternal, 3000);
            }
        });
    } catch (err) {
        console.error('[Comms Bridge] Failed to create internal WebSocket:', err.message);
        if (!reconnectTimer) {
            reconnectTimer = setTimeout(connectInternal, 3000);
        }
    }
}

/**
 * Mount the comms bridge endpoints on the Express app
 */
function mountCommsBridge({ app, settings, logger }) {
    const port = settings.uiPort || 1881;
    const host = settings.uiHost || '127.0.0.1';
    commsUrl = `ws://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}/nodered/comms`;

    logger.info(`[Comms Bridge] Will connect to internal comms at: ${commsUrl}`);

    // SSE endpoint — server pushes Node-RED comms messages to the browser
    app.get('/nodered/comms-bridge', (req, res) => {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*',
        });

        // Send a heartbeat immediately so the client knows the connection is alive
        res.write(`data: ${JSON.stringify([{ topic: 'comms-bridge', data: 'connected' }])}\n\n`);

        sseClients.add(res);

        req.on('close', () => {
            sseClients.delete(res);
        });

        // Ensure internal WebSocket is connected
        connectInternal();
    });

    // POST endpoint — browser sends messages (subscribe, etc.) to Node-RED
    app.post('/nodered/comms-bridge', (req, res) => {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            if (internalWs && internalWs.readyState === WebSocket.OPEN) {
                try {
                    internalWs.send(body);
                    res.json({ ok: true });
                } catch (err) {
                    res.status(500).json({ error: err.message });
                }
            } else {
                // Try to connect if not connected
                connectInternal();
                res.status(503).json({ error: 'Bridge not connected yet' });
            }
        });
    });

    // Start internal connection after a short delay (give Node-RED time to start)
    setTimeout(connectInternal, 3000);
}

module.exports = { mountCommsBridge };
