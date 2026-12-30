// packets.js
//
// Encoding and decoding packets, in whichever format they use.
//
// A decoded packet has the same fields in both formats:
//
//   {
//     version: { major, minor },   which format it was in
//     type,                        a name from PACKET_TYPES
//     ttl, spread, flags,
//     from: { node_id, conn_id },
//     to,                          fields depend on the type, see destinationFields()
//     msg_id,
//     payload                      always a Uint8Array
//   }
//
// It can be passed straight back to encodePacket(). To send it on in the other
// format, change `version` first.

import { PAN_ENCODING_BINARY, PAN_ENCODING_JSON } from './constants.js';
import { PacketError } from './errors.js';
import { normalizeHeader } from './normalizePacket.js';
import { isNodeOnlyType } from './packetTypes.js';
import { encodeBinaryPacket, decodeBinaryPacket } from './binaryFormat.js';
import { encodeJsonPacket, decodeJsonPacket } from './jsonFormat.js';

/**
 * Turns a packet into bytes, in the format that `packet.version` names.
 * Throws a PacketError if the packet is not valid.
 */
export function encodePacket(packet) {
    switch (packet?.version?.major) {
        case PAN_ENCODING_BINARY.major:
            return encodeBinaryPacket(packet);

        case PAN_ENCODING_JSON.major:
            return encodeJsonPacket(packet);

        default:
            throw new PacketError('unsupported_version', 'packet.version must be PAN_ENCODING_BINARY or PAN_ENCODING_JSON');
    }
}

/**
 * Turns received bytes into a packet. Takes a Uint8Array, a Node.js Buffer or
 * an ArrayBuffer. Throws a PacketError if they are not a valid packet.
 *
 * The payload is not copied: it is a window into `data`. Copy it if `data`
 * will be used again for something else.
 */
export function decodePacket(data) {
    const bytes = toPlainBytes(data);

    switch (bytes[0]) {
        case PAN_ENCODING_BINARY.major:
            return decodeBinaryPacket(bytes);

        case PAN_ENCODING_JSON.major:
            return decodeJsonPacket(bytes);

        default:
            throw new PacketError('unsupported_version', `Unsupported packet version: ${bytes[0]}`);
    }
}

function toPlainBytes(data) {
    if (data instanceof ArrayBuffer) {
        return new Uint8Array(data);
    }
    // A Buffer is a Uint8Array too, but some of its methods behave differently.
    // A plain view of the same memory makes the result the same everywhere.
    if (data instanceof Uint8Array) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    throw new TypeError('Expected a Uint8Array or an ArrayBuffer');
}

/** True if the header is valid, and of a type that an actor can send or receive. */
export function isValidActorPacket(packet) {
    try {
        const header = normalizeHeader(packet);
        return !isNodeOnlyType(header.type);
    } catch {
        return false;
    }
}
