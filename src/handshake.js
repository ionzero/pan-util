// handshake.js
//
// Creating and checking the tokens of the PAN handshake (see Handshake.md).
//
//   1. The caller sends a nonce.
//   2. The node answers with a helo token. It proves who the node is, because
//      it is signed and contains that nonce.
//   3. The caller answers with a login token. It proves who the caller is, in
//      the same way, with a nonce from the node.
//
// Actors and nodes both use this, so that there is only one copy of the rules
// to get right. Nothing here depends on how the messages are carried.
//
// An `identity` is a Vouchsafe identity: anything with a `urn` and a `keypair`.

import { createAttestation, validateVouchToken } from 'vouchsafe';
import { isValidId } from './ids.js';

// The namespace for every ID that PAN itself defines.
export const PAN_ROOT_ID = '219dd24f-63c4-5e35-b886-da1b21ecc0e0';

export const PURPOSES = {
    HELO: 'pan-helo',
    ACTOR_LOGIN: 'pan-login',
    PEER_LOGIN: 'pan-peer-login',
    SUPERACTOR_LOGIN: 'pan-superactor-login',
    // For the reusable tokens that say who may connect at all.
    ACTOR_CONNECT: 'actor-connect',
    NODE_CONNECT: 'node-connect'
};

/** Thrown when a token is not valid for this handshake. */
export class HandshakeError extends Error {
    constructor(message) {
        super(message);
        this.name = 'HandshakeError';
    }
}

// Vouchsafe sets `nbf`, "not valid before", to the current time unless told
// not to. A node or actor may have a wrong clock, or none, and would then
// refuse good tokens. The nonces already show that a token is new.
const NO_CLOCK = { nbf: null };

/**
 * Creates the token with which a node identifies itself.
 *
 * @param {object} identity - The identity that the node uses on this side. It can
 *   have one for actors and another one for nodes.
 * @param {object} details
 * @param {string} details.nodeId - The node's ID, from its configuration.
 * @param {string} details.nonce - The nonce that the caller sent.
 * @param {string} details.nodeNonce - A new nonce, for the login token.
 * @param {string[]} [details.certificateFingerprints] - See Handshake.md.
 * @param {string[]} [details.hostnames] - From the operator's configuration,
 *   never from the request. Otherwise anyone in between could choose them.
 * @param {string} [details.serverName]
 * @param {string} [details.welcomeMessage]
 */
export function createHeloToken(identity, details) {
    return createAttestation(identity.urn, identity.keypair, {
        ...NO_CLOCK,
        purpose: PURPOSES.HELO,
        nonce: details.nonce,
        node_nonce: details.nodeNonce,
        node_id: details.nodeId,
        cert_sha256: details.certificateFingerprints,
        hostnames: details.hostnames,
        server_name: details.serverName,
        welcome_message: details.welcomeMessage
    });
}

/**
 * Checks a helo token, and returns what it says about the node.
 * Throws a HandshakeError if it is not a valid answer to `nonce`.
 *
 * This shows who signed the token. It does not show that the node is to be
 * trusted, nor that nobody is in between. For that, see isLinkVerified().
 *
 * It does not show either that the node ID really belongs to this URN. Nodes know
 * the URNs of their peers, and check that themselves. Actors get their address
 * from their node, so they have to take its word anyway.
 */
export async function verifyHeloToken(token, nonce) {
    const claims = await verifyAttestation(token, PURPOSES.HELO);

    // An old token, recorded by someone who is not this node, has another nonce.
    if (claims.nonce !== nonce) {
        throw new HandshakeError('The helo token answers a different request');
    }
    if (!isValidId(claims.node_id)) {
        throw new HandshakeError('The helo token has no valid node ID');
    }
    if (!isValidId(claims.node_nonce)) {
        throw new HandshakeError('The helo token has no valid node nonce');
    }

    return {
        urn: claims.iss,
        nodeId: claims.node_id.toLowerCase(),
        nodeNonce: claims.node_nonce,
        // The node's clock when it answered, in seconds. It may be wrong.
        time: claims.iat,
        certificateFingerprints: listOfText(claims.cert_sha256),
        hostnames: listOfText(claims.hostnames),
        serverName: claims.server_name,
        welcomeMessage: claims.welcome_message
    };
}

/**
 * Returns whether the connection really leads to the node that signed the helo
 * token. Without this check, someone in between could pass the messages of the
 * handshake along, and then read or change everything that follows.
 *
 * There are two ways to be sure:
 * - The certificate of this connection is one that the node names.
 * - A certificate authority confirmed the hostname, and the node says that the
 *   hostname is its own. Browsers need this one, because a page cannot see the
 *   certificate.
 *
 * @param {object} node - The result of verifyHeloToken().
 * @param {object} connection - Leave out whatever is not known.
 * @param {string} [connection.certificateFingerprint]
 * @param {string} [connection.confirmedHostname] - Only if the certificate was
 *   accepted by the browser or the TLS library.
 */
export function isLinkVerified(node, { certificateFingerprint, confirmedHostname }) {
    if (certificateFingerprint && node.certificateFingerprints.includes(certificateFingerprint)) {
        return true;
    }
    return Boolean(confirmedHostname) && node.hostnames.includes(confirmedHostname);
}

/**
 * Creates the token with which an actor or a node logs in.
 *
 * @param {object} identity - The caller's identity.
 * @param {string} purpose - PURPOSES.ACTOR_LOGIN, PEER_LOGIN or SUPERACTOR_LOGIN.
 * @param {object} node - The result of verifyHeloToken().
 */
export function createLoginToken(identity, purpose, node) {
    return createAttestation(identity.urn, identity.keypair, {
        ...NO_CLOCK,
        purpose,
        nonce: node.nodeNonce,
        aud: node.urn
    });
}

/**
 * Checks a login token, and returns the URN of the caller.
 * Throws a HandshakeError if it is not valid for this login.
 *
 * @param {string} token
 * @param {object} expected
 * @param {string} expected.purpose
 * @param {string} expected.nodeNonce - The nonce in this node's helo token.
 * @param {string} expected.nodeUrn - This node.
 */
export async function verifyLoginToken(token, { purpose, nodeNonce, nodeUrn }) {
    const claims = await verifyAttestation(token, purpose);

    if (claims.nonce !== nodeNonce) {
        throw new HandshakeError('The login token answers a different helo');
    }
    // Without this, a node that you log in to could use your token to log in to
    // another node as you.
    if (claims.aud !== nodeUrn) {
        throw new HandshakeError('The login token is meant for another node');
    }
    return claims.iss;
}

async function verifyAttestation(token, purpose) {
    if (typeof token !== 'string') {
        throw new HandshakeError('The token is missing');
    }

    let claims;
    try {
        claims = await validateVouchToken(token);
    } catch (error) {
        throw new HandshakeError(`The token is not valid: ${error.message}`);
    }

    // The other kinds are vouches and revocations. They are about another
    // token, and say nothing about the one who sends them.
    if (claims.kind !== 'vch:attest') {
        throw new HandshakeError('The token is not an attestation');
    }
    if (claims.purpose !== purpose) {
        throw new HandshakeError(`The token is not for ${purpose}`);
    }
    return claims;
}

function listOfText(value) {
    const list = Array.isArray(value) ? value : [];
    return list.filter((item) => typeof item === 'string');
}
