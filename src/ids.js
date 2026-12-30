// ids.js
//
// Nodes, connections, groups, message types and messages all have 128-bit IDs.
// They are UUID strings in JavaScript and 16 bytes in a binary packet.

import { NULL_ID } from './constants.js';

const ID_BYTES = 16;

// Any 128-bit value is a valid PAN ID, so this checks only the layout. It does
// not check the UUID version, because NULL_ID, among others, does not have one.
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidId(value) {
    return typeof value === 'string' && ID_PATTERN.test(value);
}

export function isNullId(id) {
    return id === NULL_ID;
}

/** Converts a UUID string to its 16 bytes. */
export function uuidToBytes(uuid) {
    if (!isValidId(uuid)) {
        throw new TypeError(`Not a valid UUID: ${uuid}`);
    }

    const hex = uuid.replaceAll('-', '');
    const bytes = new Uint8Array(ID_BYTES);

    for (let i = 0; i < ID_BYTES; i++) {
        const hexPair = hex.slice(i * 2, i * 2 + 2);
        bytes[i] = parseInt(hexPair, 16);
    }

    return bytes;
}

/** Converts 16 bytes to a UUID string, in lower case. */
export function bytesToUuid(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length !== ID_BYTES) {
        throw new TypeError('Expected a Uint8Array of 16 bytes');
    }

    let hex = '';
    for (const byte of bytes) {
        hex += byte.toString(16).padStart(2, '0');
    }

    const parts = [
        hex.slice(0, 8),
        hex.slice(8, 12),
        hex.slice(12, 16),
        hex.slice(16, 20),
        hex.slice(20)
    ];
    return parts.join('-');
}
