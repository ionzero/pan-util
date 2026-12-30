// envelope.js
//
// The envelope around every message of a SuperActor (see SuperActors.md).
//
// This is the only file that knows how an envelope is signed. Everyone else
// works with the fields that openEnvelope() returns, so another format can be
// added here without changing anything else.
//
// An `identity` is a Vouchsafe identity: anything with a `urn` and a `keypair`.

import { v4 as createId } from 'uuid';
import { createAttestation, validateVouchToken } from 'vouchsafe';

// For messages between SuperActors. Those between a SuperActor and its node have
// one of the purposes in the node's configuration.
export const CONTROL_GROUP_PURPOSE = 'pan-control-group';
export const CONTROL_DIRECT_PURPOSE = 'pan-control-direct';

// A message is too old, or from the future, if its time is further away than
// this. In seconds.
export const MAX_TIME_DIFFERENCE = 60;

const VOUCHSAFE = 'vouchsafe';

// The fields that the maker of a message chooses.
const FIELDS = ['aud', 'purpose', 'iat', 'reply_to', 'message_type', 'content'];

/** Thrown when an envelope cannot be opened. */
export class EnvelopeError extends Error {
    constructor(message) {
        super(message);
        this.name = 'EnvelopeError';
    }
}

/**
 * Signs a message. Returns `{ envelope, jti }`: the envelope to send, which is
 * `{ format, body }`, and the ID of the message.
 *
 * @param {object} identity - Who the message is from.
 * @param {object} message
 * @param {string} message.purpose
 * @param {number} message.iat - The time in seconds. For a message to a node,
 *   that should be the time of that node.
 * @param {object} message.content
 * @param {string} [message.aud] - The URN of whoever it is for.
 * @param {string} [message.reply_to] - The `jti` of the message that it answers.
 * @param {string} [message.message_type] - For the control group.
 */
export async function createEnvelope(identity, message) {
    const jti = createId();
    // Vouchsafe would add `nbf`, "not valid before". `iat` is enough for us.
    const claims = { nbf: null, jti };
    for (const field of FIELDS) {
        if (message[field] !== undefined) {
            claims[field] = message[field];
        }
    }
    const body = await createAttestation(identity.urn, identity.keypair, claims);
    return { envelope: { format: VOUCHSAFE, body }, jti };
}

/**
 * Opens an envelope, and returns the fields of the message, with `iss` and `jti`.
 * Throws an EnvelopeError if it is not valid.
 *
 * This only shows who made the message and that nobody changed it. Whether it is
 * recent, and meant for the one who opens it, is for the caller to check.
 */
export async function openEnvelope(envelope) {
    if (envelope?.format !== VOUCHSAFE || typeof envelope.body !== 'string') {
        throw new EnvelopeError('The envelope has an unknown format');
    }

    let claims;
    try {
        claims = await validateVouchToken(envelope.body);
    } catch (error) {
        throw new EnvelopeError(`The envelope is not valid: ${error.message}`);
    }

    const { kind, iss, jti, purpose, iat, content } = claims;
    // The other kinds are vouches and revocations, which are about other tokens.
    if (kind !== 'vch:attest') {
        throw new EnvelopeError('The envelope is not an attestation');
    }
    const isObject = typeof content === 'object' && content !== null && !Array.isArray(content);
    if (!isObject || typeof purpose !== 'string' || !Number.isFinite(iat)) {
        throw new EnvelopeError('The envelope is not complete');
    }

    const message = { iss, jti };
    for (const field of FIELDS) {
        message[field] = claims[field];
    }
    return message;
}

/** Returns whether a message was made at about this time. Both in seconds. */
export function isRecent(message, now) {
    return Math.abs(message.iat - now) <= MAX_TIME_DIFFERENCE;
}
