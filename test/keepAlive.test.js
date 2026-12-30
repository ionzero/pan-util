import assert from 'node:assert/strict';
import { KeepAlive } from '../index.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('KeepAlive', () => {
    let pings;
    let silences;
    let keepAlive;

    beforeEach(() => {
        pings = 0;
        silences = 0;
        keepAlive = new KeepAlive({
            pingInterval: 40,
            timeout: 120,
            sendPing: () => { pings++; },
            onSilent: () => { silences++; }
        });
    });

    afterEach(() => keepAlive.stop());

    it('asks, and then gives up once', async () => {
        keepAlive.start();
        await wait(100);
        assert.ok(pings >= 1);
        assert.equal(silences, 0);
        await wait(200);
        assert.equal(silences, 1);
    });

    it('does not ask while things arrive', async () => {
        keepAlive.start();
        for (let i = 0; i < 15; i++) {
            keepAlive.heard();
            await wait(10);
        }
        assert.equal(pings, 0);
        assert.equal(silences, 0);
    });

    it('does not give up on someone who only answers', async () => {
        keepAlive.options.sendPing = () => {
            pings++;
            keepAlive.heard();
        };
        keepAlive.start();
        await wait(300);
        assert.ok(pings >= 3);
        assert.equal(silences, 0);
    });

    it('does nothing after stop()', async () => {
        keepAlive.start();
        keepAlive.stop();
        await wait(200);
        assert.equal(pings + silences, 0);
    });
});
