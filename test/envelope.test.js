import assert from 'node:assert/strict';
import { createVouchsafeIdentity, createAttestation, createVouchToken } from 'vouchsafe';
import { EnvelopeError, createEnvelope, isRecent, openEnvelope } from '../index.js';

describe('Envelopes', () => {
    let identity;
    let other;
    const message = {
        aud: 'urn:vouchsafe:node.abc',
        purpose: 'pan-node:peers:v1',
        iat: 5000,
        reply_to: 'earlier',
        message_type: 'some-type',
        content: { command: 'list' }
    };

    before(async () => {
        identity = await createVouchsafeIdentity('super-actor');
        other = await createVouchsafeIdentity('someone-else');
    });

    it('return the message that went in, with who made it and an ID', async () => {
        const { envelope, jti: expectedId } = await createEnvelope(identity, message);
        const { iss, jti, ...rest } = await openEnvelope(envelope);
        assert.equal(iss, identity.urn);
        assert.equal(jti, expectedId);
        assert.deepEqual(rest, message);
    });

    it('have a new ID each time', async () => {
        const first = await createEnvelope(identity, message);
        const second = await createEnvelope(identity, message);
        assert.notEqual(first.jti, second.jti);
    });

    it('do not let the maker choose who they are from', async () => {
        const { envelope } = await createEnvelope(identity, { ...message, iss: other.urn });
        assert.equal((await openEnvelope(envelope)).iss, identity.urn);
    });

    const refused = {
        'nothing': async () => undefined,
        'another format': async () => ({ ...(await createEnvelope(identity, message)).envelope, format: 'plain' }),
        'a body that is not text': async () => ({ format: 'vouchsafe', body: { a: 1 } }),
        'a body that is not a token': async () => ({ format: 'vouchsafe', body: 'hello' }),
        'a changed body': async () => {
            const { format, body } = (await createEnvelope(identity, message)).envelope;
            const [header, claims, signature] = body.split('.');
            const changed = JSON.parse(Buffer.from(claims, 'base64url'));
            changed.content.command = 'remove';
            const encoded = Buffer.from(JSON.stringify(changed)).toString('base64url');
            return { format, body: [header, encoded, signature].join('.') };
        },
        'no content': async () => (await createEnvelope(identity, { ...message, content: undefined })).envelope,
        'a list as content': async () => (await createEnvelope(identity, { ...message, content: [] })).envelope,
        'no purpose': async () => (await createEnvelope(identity, { ...message, purpose: undefined })).envelope,
        'a vouch instead of a message': async () => {
            const token = await createAttestation(other.urn, other.keypair, { purpose: 'x' });
            const body = await createVouchToken(token, identity.urn, identity.keypair, { purpose: 'x', content: {} });
            return { format: 'vouchsafe', body };
        }
    };
    for (const [description, make] of Object.entries(refused)) {
        it(`are refused with ${description}`, async () => {
            await assert.rejects(openEnvelope(await make()), EnvelopeError);
        });
    }

    it('are recent for a minute, before and after', () => {
        for (const [now, expected] of [[5000, true], [5060, true], [4940, true], [5061, false], [4939, false]]) {
            assert.equal(isRecent(message, now), expected, `at ${now}`);
        }
    });
});
