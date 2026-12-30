// binaryFormat.js
//
// The binary packet format, major version 0x01. Nodes always use it with each
// other. The header has a fixed size, so a node can route a packet without
// parsing anything:
//
//   offset  size
//        0     1  major version, 0x01
//        1     1  minor version, 0x00
//        2     2  length of the whole packet
//        4     1  spread
//        5     1  ttl
//        6     1  packet type
//        7     1  flags
//        8    16  from: node ID
//       24    16  from: connection ID
//       40    16  to: node ID or group ID
//       56    16  to: connection ID, message type or key ID
//       72    16  message ID
//       88     …  payload
//
// Numbers of more than one byte have the most significant byte first.

import { PAN_ENCODING_BINARY, ROUTING_ENVELOPE_SIZE } from './constants.js';
import { PacketError } from './errors.js';
import { uuidToBytes, bytesToUuid } from './ids.js';
import { normalizeHeader } from './normalizePacket.js';
import { PACKET_TYPES, packetTypeName, destinationFields } from './packetTypes.js';
import { payloadToBytes, checkSize } from './payload.js';

const ID_SIZE = 16;

export function encodeBinaryPacket(packet) {
    const header = normalizeHeader(packet);
    const payload = payloadToBytes(packet.payload);
    const packetLength = ROUTING_ENVELOPE_SIZE + payload.length;
    checkSize(header.type, payload.length, packetLength);

    const bytes = new Uint8Array(packetLength);
    const view = new DataView(bytes.buffer);

    bytes[0] = PAN_ENCODING_BINARY.major;
    bytes[1] = PAN_ENCODING_BINARY.minor;
    view.setUint16(2, packetLength);
    bytes[4] = header.spread;
    bytes[5] = header.ttl;
    bytes[6] = PACKET_TYPES[header.type];
    bytes[7] = header.flags;

    const [firstField, secondField] = destinationFields(header.type);
    bytes.set(uuidToBytes(header.from.node_id), 8);
    bytes.set(uuidToBytes(header.from.conn_id), 24);
    bytes.set(uuidToBytes(header.to[firstField]), 40);
    bytes.set(uuidToBytes(header.to[secondField]), 56);
    bytes.set(uuidToBytes(header.msg_id), 72);

    bytes.set(payload, ROUTING_ENVELOPE_SIZE);
    return bytes;
}

export function decodeBinaryPacket(bytes) {
    if (bytes.length < ROUTING_ENVELOPE_SIZE) {
        throw new PacketError('invalid_packet', 'Packet is too short');
    }

    const minor = bytes[1];
    if (minor !== PAN_ENCODING_BINARY.minor) {
        throw new PacketError('unsupported_version', `Unsupported binary minor version: ${minor}`);
    }

    // `bytes` may be a window into a larger buffer, so the view needs its offset.
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const packetLength = view.getUint16(2);
    if (packetLength !== bytes.length) {
        throw new PacketError('invalid_packet', 'Packet length does not match its header');
    }

    // The type has to be known before the destination can be read, because it
    // decides what the two destination fields are called.
    const typeNumber = bytes[6];
    const type = packetTypeName(typeNumber);
    if (type === null) {
        throw new PacketError('unknown_type', `Unknown packet type: ${typeNumber}`);
    }
    const [firstField, secondField] = destinationFields(type);

    const header = normalizeHeader({
        type,
        spread: bytes[4],
        ttl: bytes[5],
        flags: bytes[7],
        from: {
            node_id: readId(bytes, 8),
            conn_id: readId(bytes, 24)
        },
        to: {
            [firstField]: readId(bytes, 40),
            [secondField]: readId(bytes, 56)
        },
        msg_id: readId(bytes, 72)
    });

    const payload = bytes.subarray(ROUTING_ENVELOPE_SIZE);
    checkSize(type, payload.length, packetLength);

    return { version: { ...PAN_ENCODING_BINARY }, ...header, payload };
}

function readId(bytes, offset) {
    return bytesToUuid(bytes.subarray(offset, offset + ID_SIZE));
}
