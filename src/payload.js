// payload.js
//
// A payload is always bytes on the wire, and always bytes when it is received.
// PAN does not know or care what they mean.

import { MAX_PACKET_SIZE, MAX_PAYLOAD_SIZE, MAX_SEALED_PAYLOAD_SIZE } from './constants.js';
import { PacketError } from './errors.js';

/**
 * Returns the bytes to send for a payload.
 *
 * Bytes are sent as they are. As a convenience, any other value is sent as
 * JSON text. The receiver still gets bytes and has to decode them itself,
 * because nothing in the packet says that they are JSON.
 */
export function payloadToBytes(payload) {
    if (payload === undefined || payload === null) {
        return new Uint8Array(0);
    }

    // These hold bytes, but JSON.stringify would turn an ArrayBuffer into
    // "{}" and the others into an object with a field for every element.
    if (payload instanceof ArrayBuffer) {
        return new Uint8Array(payload);
    }
    if (ArrayBuffer.isView(payload)) {
        return new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength);
    }

    const json = JSON.stringify(payload);
    if (json === undefined) {
        // JSON.stringify returns undefined for functions and symbols.
        throw new PacketError('invalid_packet', `Cannot send a ${typeof payload} as a payload`);
    }
    return new TextEncoder().encode(json);
}

// Only messages that carry an app's data have a limit of their own.
const PAYLOAD_LIMITS = {
    direct: MAX_PAYLOAD_SIZE,
    broadcast: MAX_PAYLOAD_SIZE,
    sealed: MAX_SEALED_PAYLOAD_SIZE
};

/** Throws if a packet is over the limit, or has too much payload for its type. */
export function checkSize(typeName, payloadSize, packetSize) {
    const payloadLimit = PAYLOAD_LIMITS[typeName];

    if (payloadLimit !== undefined && payloadSize > payloadLimit) {
        throw new PacketError('too_large', `Payload is ${payloadSize} bytes, over the limit of ${payloadLimit}`);
    }
    if (packetSize > MAX_PACKET_SIZE) {
        throw new PacketError('too_large', `Packet is ${packetSize} bytes, over the limit of ${MAX_PACKET_SIZE}`);
    }
}

/**
 * Decodes the payload of a packet that is known to contain JSON.
 * Throws a SyntaxError if it does not.
 */
export function decodeJsonPayload(packet) {
    const text = new TextDecoder().decode(packet.payload);
    return JSON.parse(text);
}
