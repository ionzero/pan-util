// keepAlive.js
//
// Notices when the other side of a connection is gone.
//
// A connection can die without a word: a laptop goes to sleep, or a phone
// leaves the Wi-Fi. Neither side is told, and the connection looks open. So a
// side that has heard nothing for a while asks, with a PAN ping. If it still
// hears nothing, it gives up.
//
// Some transports can do this themselves, but PAN does not rely on that.

export class KeepAlive {
    /**
     * @param {object} options
     * @param {number} options.pingInterval - Milliseconds of silence before
     *   asking, and between one question and the next.
     * @param {number} options.timeout - Milliseconds of silence before giving up.
     * @param {() => void} options.sendPing
     * @param {() => void} options.onSilent - Called once, after giving up.
     */
    constructor(options) {
        this.options = options;
        this.timer = null;
        this.lastHeardAt = 0;
    }

    start() {
        this.stop();
        this.heard();
        this.checkAgainIn(this.options.pingInterval);
    }

    stop() {
        clearTimeout(this.timer);
    }

    /** Must be called for everything that arrives, whatever it is. */
    heard() {
        // This clock only goes forward, unlike the time of day.
        this.lastHeardAt = performance.now();
    }

    check() {
        const { pingInterval, timeout, sendPing, onSilent } = this.options;
        const silence = performance.now() - this.lastHeardAt;

        if (silence >= timeout) {
            onSilent();
        } else if (silence >= pingInterval) {
            // The next check may be the last one, so it must not come too late.
            this.checkAgainIn(Math.min(pingInterval, timeout - silence));
            sendPing();
        } else {
            // Something arrived since the last check. Wait for what is left.
            this.checkAgainIn(pingInterval - silence);
        }
    }

    checkAgainIn(milliseconds) {
        // Rounded up. A timer that fires a fraction too early would otherwise
        // lead to another one for that fraction.
        this.timer = setTimeout(() => this.check(), Math.ceil(milliseconds));
    }
}
