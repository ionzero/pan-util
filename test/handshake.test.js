import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Identity, createVouchToken } from 'vouchsafe';
import {
    PURPOSES,
    HandshakeError,
    nodeIdForUrn,
    createHeloToken,
    verifyHeloToken,
    isLinkVerified,
    createLoginToken,
    verifyLoginToken
} from '../index.js';

describe('Handshake tokens', () => {
    const FINGERPRINT = 'ab'.repeat(32);
    const OTHER_FINGERPRINT = 'cd'.repeat(32);

    let nodeIdentity;
    let actorIdentity;
    let nonce;
    let nodeNonce;

    before(async () => {
        nodeIdentity = await Identity.create('test-node');
        actorIdentity = await Identity.create('test-actor');
    });

    beforeEach(() => {
        nonce = randomUUID();
        nodeNonce = randomUUID();
    });

    function assertRefused(promise, pattern) {
        return assert.rejects(promise, (error) => {
            assert.ok(error instanceof HandshakeError, error.stack);
            assert.match(error.message, pattern);
            return true;
        });
    }

    describe('nodeIdForUrn', () => {
        it('always gives the same ID for the same URN', () => {
            // A fixed value, so that other implementations can compare.
            assert.equal(nodeIdForUrn('urn:vouchsafe:example.abc'), '3dc0ddcb-ba02-57ae-8f71-68347d1f12f6');
        });
    });

    describe('helo token', () => {
        it('tells the caller about the node', async () => {
            const token = await createHeloToken(nodeIdentity, {
                nonce,
                nodeNonce,
                certificateFingerprints: [FINGERPRINT],
                hostnames: ['node.example.org'],
                serverName: 'My node',
                welcomeMessage: 'Hello'
            });

            const { time, ...node } = await verifyHeloToken(token, nonce);
            assert.ok(Math.abs(time - Date.now() / 1000) < 3);
            assert.deepEqual(node, {
                urn: nodeIdentity.urn,
                nodeId: nodeIdForUrn(nodeIdentity.urn),
                nodeNonce,
                certificateFingerprints: [FINGERPRINT],
                hostnames: ['node.example.org'],
                serverName: 'My node',
                welcomeMessage: 'Hello'
            });
        });

        it('can leave out everything that is optional', async () => {
            const token = await createHeloToken(nodeIdentity, { nonce, nodeNonce });
            const node = await verifyHeloToken(token, nonce);
            assert.deepEqual(node.certificateFingerprints, []);
            assert.deepEqual(node.hostnames, []);
        });

        it('does not depend on the clock', async () => {
            const token = await createHeloToken(nodeIdentity, { nonce, nodeNonce });
            const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
            assert.equal('exp' in claims, false);
            assert.equal(typeof claims.nbf === 'number', false);
        });

        it('refuses a recorded token', async () => {
            const token = await createHeloToken(nodeIdentity, { nonce: randomUUID(), nodeNonce });
            await assertRefused(verifyHeloToken(token, nonce), /answers a different request/);
        });

        it('refuses the node ID of another node', async () => {
            const token = await nodeIdentity.attest({
                purpose: PURPOSES.HELO,
                nonce,
                node_nonce: nodeNonce,
                node_id: nodeIdForUrn(actorIdentity.urn)
            });
            await assertRefused(verifyHeloToken(token, nonce), /does not belong/);
        });

        it('refuses a token without a node nonce', async () => {
            const token = await createHeloToken(nodeIdentity, { nonce });
            await assertRefused(verifyHeloToken(token, nonce), /no valid node nonce/);
        });

        it('ignores fingerprints and hostnames of the wrong type', async () => {
            const token = await createHeloToken(nodeIdentity, {
                nonce, nodeNonce, certificateFingerprints: 'x', hostnames: [1, null, 'a.example']
            });
            const node = await verifyHeloToken(token, nonce);
            assert.deepEqual(node.certificateFingerprints, []);
            assert.deepEqual(node.hostnames, ['a.example']);
        });
    });

    describe('isLinkVerified', () => {
        const node = { certificateFingerprints: [FINGERPRINT], hostnames: ['node.example.org'] };

        const cases = [
            ['the certificate that the node names', { certificateFingerprint: FINGERPRINT }, true],
            ['another certificate', { certificateFingerprint: OTHER_FINGERPRINT }, false],
            ['a confirmed hostname that the node names', { confirmedHostname: 'node.example.org' }, true],
            ['a confirmed hostname that the node does not name', { confirmedHostname: 'evil.example.org' }, false],
            ['nothing known about the connection', {}, false]
        ];
        for (const [description, connection, expected] of cases) {
            it(`is ${expected} for ${description}`, () => {
                assert.equal(isLinkVerified(node, connection), expected);
            });
        }

        it('is false when the node and the connection both say nothing', () => {
            const silentNode = { certificateFingerprints: [], hostnames: [] };
            assert.equal(isLinkVerified(silentNode, { certificateFingerprint: undefined }), false);
        });
    });

    describe('login token', () => {
        let node;
        let expected;

        beforeEach(() => {
            node = { urn: nodeIdentity.urn, nodeNonce };
            expected = { purpose: PURPOSES.ACTOR_LOGIN, nodeNonce, nodeUrn: nodeIdentity.urn };
        });

        it('shows who the caller is', async () => {
            const token = await createLoginToken(actorIdentity, PURPOSES.ACTOR_LOGIN, node);
            assert.equal(await verifyLoginToken(token, expected), actorIdentity.urn);
        });

        it('refuses a token for another login', async () => {
            const token = await createLoginToken(actorIdentity, PURPOSES.ACTOR_LOGIN, { ...node, nodeNonce: randomUUID() });
            await assertRefused(verifyLoginToken(token, expected), /answers a different helo/);
        });

        it('refuses a token for another node', async () => {
            const token = await createLoginToken(actorIdentity, PURPOSES.ACTOR_LOGIN, { ...node, urn: actorIdentity.urn });
            await assertRefused(verifyLoginToken(token, expected), /meant for another node/);
        });

        it('refuses the login of an actor where a node is expected', async () => {
            const token = await createLoginToken(actorIdentity, PURPOSES.ACTOR_LOGIN, node);
            await assertRefused(verifyLoginToken(token, { ...expected, purpose: PURPOSES.PEER_LOGIN }), /is not for pan-peer-login/);
        });

        it("refuses the node's own helo token", async () => {
            const token = await createHeloToken(nodeIdentity, { nonce, nodeNonce });
            await assertRefused(verifyLoginToken(token, expected), /is not for pan-login/);
        });

        it('refuses a vouch for a valid token', async () => {
            const token = await createLoginToken(actorIdentity, PURPOSES.ACTOR_LOGIN, node);
            const vouch = await createVouchToken(token, nodeIdentity.urn, nodeIdentity.keypair, {
                purpose: PURPOSES.ACTOR_LOGIN, nonce: nodeNonce, aud: nodeIdentity.urn
            });
            await assertRefused(verifyLoginToken(vouch, expected), /not an attestation/);
        });

        it('refuses a token that was changed', async () => {
            const token = await createLoginToken(actorIdentity, PURPOSES.ACTOR_LOGIN, node);
            const [header, body, signature] = token.split('.');
            const claims = JSON.parse(Buffer.from(body, 'base64url'));
            claims.iss = nodeIdentity.urn;
            const changedBody = Buffer.from(JSON.stringify(claims)).toString('base64url');
            await assertRefused(verifyLoginToken(`${header}.${changedBody}.${signature}`, expected), /not valid/);
        });

        for (const notAToken of [undefined, null, 5, {}, '', 'abc', 'a.b.c']) {
            it(`refuses ${JSON.stringify(notAToken)}`, async () => {
                await assertRefused(verifyLoginToken(notAToken, expected), /missing|not valid/);
            });
        }
    });
});
