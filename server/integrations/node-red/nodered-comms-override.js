/**
 * nodered-comms-override.js
 *
 * This script is injected into the Node-RED editor via editorTheme.page.scripts.
 * It intercepts WebSocket connections to /nodered/comms and replaces them with
 * an HTTP-based transport (SSE + fetch), allowing Node-RED to work through
 * proxies that don't support WebSocket upgrades (like AWS ALB).
 */
(function() {
    'use strict';

    var OriginalWebSocket = window.WebSocket;

    // Fake WebSocket that uses SSE (Server-Sent Events) + HTTP POST
    function PollingWebSocket(url, protocols) {
        var self = this;
        this.url = url;
        this.readyState = 0; // CONNECTING
        this.bufferedAmount = 0;
        this.extensions = '';
        this.protocol = '';
        this.binaryType = 'blob';
        this._eventHandlers = {};
        this._eventSource = null;

        // Build the SSE bridge URL
        var bridgeUrl = url.replace(/^wss?:/, window.location.protocol);
        // Replace /nodered/comms with /nodered/comms-bridge
        bridgeUrl = bridgeUrl.replace(/\/nodered\/comms(\?.*)?$/, '/nodered/comms-bridge');
        this._bridgeUrl = bridgeUrl;
        // POST URL (same as SSE URL but via POST)
        this._postUrl = bridgeUrl;

        // Connect via SSE
        setTimeout(function() {
            try {
                self._eventSource = new EventSource(self._bridgeUrl);

                self._eventSource.onopen = function() {
                    self.readyState = 1; // OPEN
                    self._dispatch('open', { type: 'open' });
                };

                self._eventSource.onmessage = function(event) {
                    self._dispatch('message', {
                        type: 'message',
                        data: event.data,
                        origin: self.url,
                        lastEventId: event.lastEventId
                    });
                };

                self._eventSource.onerror = function() {
                    if (self._eventSource && self._eventSource.readyState === EventSource.CLOSED) {
                        self.readyState = 3; // CLOSED
                        self._dispatch('close', { type: 'close', code: 1006, reason: 'SSE connection closed' });
                    }
                };
            } catch (err) {
                self.readyState = 3;
                self._dispatch('error', { type: 'error', message: err.message });
            }
        }, 0);
    }

    PollingWebSocket.prototype.send = function(data) {
        if (this.readyState !== 1) return;
        var self = this;
        fetch(this._postUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: data
        }).catch(function(err) {
            console.warn('[Comms Override] POST failed:', err.message);
        });
    };

    PollingWebSocket.prototype.close = function(code, reason) {
        this.readyState = 2; // CLOSING
        if (this._eventSource) {
            this._eventSource.close();
            this._eventSource = null;
        }
        this.readyState = 3; // CLOSED
        this._dispatch('close', { type: 'close', code: code || 1000, reason: reason || '' });
    };

    PollingWebSocket.prototype.addEventListener = function(type, handler) {
        if (!this._eventHandlers[type]) this._eventHandlers[type] = [];
        this._eventHandlers[type].push(handler);
    };

    PollingWebSocket.prototype.removeEventListener = function(type, handler) {
        if (!this._eventHandlers[type]) return;
        this._eventHandlers[type] = this._eventHandlers[type].filter(function(h) { return h !== handler; });
    };

    PollingWebSocket.prototype._dispatch = function(type, event) {
        // Call onXxx handler
        var handler = this['on' + type];
        if (typeof handler === 'function') {
            handler.call(this, event);
        }
        // Call addEventListener handlers
        var handlers = this._eventHandlers[type];
        if (handlers) {
            for (var i = 0; i < handlers.length; i++) {
                handlers[i].call(this, event);
            }
        }
    };

    // Static constants
    PollingWebSocket.CONNECTING = 0;
    PollingWebSocket.OPEN = 1;
    PollingWebSocket.CLOSING = 2;
    PollingWebSocket.CLOSED = 3;

    // Override WebSocket constructor — only intercept /nodered/comms connections
    window.WebSocket = function(url, protocols) {
        if (url && url.indexOf('/nodered/comms') !== -1) {
            console.log('[Comms Override] Intercepting comms WebSocket, using HTTP bridge instead');
            return new PollingWebSocket(url, protocols);
        }
        // For all other WebSocket connections, use the real WebSocket
        if (protocols) {
            return new OriginalWebSocket(url, protocols);
        }
        return new OriginalWebSocket(url);
    };

    // Copy static properties
    window.WebSocket.CONNECTING = OriginalWebSocket.CONNECTING;
    window.WebSocket.OPEN = OriginalWebSocket.OPEN;
    window.WebSocket.CLOSING = OriginalWebSocket.CLOSING;
    window.WebSocket.CLOSED = OriginalWebSocket.CLOSED;
    window.WebSocket.prototype = OriginalWebSocket.prototype;

    console.log('[Comms Override] Node-RED comms WebSocket override installed');
})();
