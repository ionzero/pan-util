// jsonFormat.js
//
// The JSON packet format, major version 0x7B. It is for actors in environments
// where building a binary header is inconvenient. Nodes never use it with each
// other.
//
// Only the header is JSON. The payload follows it as raw bytes:
//
//   offset  size
//        0     1  major version, 0x7B
//        1     1  minor version, 0x00
//        2     2  length of the whole packet
//        4     2  length of the JSON header
//        6     …  JSON header, in UTF-8
//        …     …  payload
//
// Numbers of more than one byte have the most significant byte first.

import { PAN_ENCODING_JSON, MAX_JSON_ENVELOPE_SIZE } from './constants.js';
import { PacketError } from './errors.js';
import { normalizeHeader } from './normalizePacket.js';
import { isNodeOnlyType } from './packetTypes.js';
import { payloadToBytes, checkSize } from './payload.js';

const PREFIX_SIZE = 6;

export function encodeJsonPacket(packet) {
    const header = normalizeHeader(packet);
    rejectNodeOnlyType(header.type);

    const payload = payloadToBytes(packet.payload);
    const headerBytes = new TextEncoder().encode(JSON.stringify(header));
    const packetLength = PREFIX_SIZE + headerBytes.length + payload.length;
    checkSize(header.type, payload.length, packetLength);
    const bytes = new Uint8Array(packetLength);
    const view = new DataView(bytes.buffer);

    bytes[0] = PAN_ENCODING_JSON.major;
    bytes[1] = PAN_ENCODING_JSON.minor;
    view.setUint16(2, packetLength);
    view.setUint16(4, headerBytes.length);
    bytes.set(headerBytes, PREFIX_SIZE);
    bytes.set(payload, PREFIX_SIZE + headerBytes.length);

    return bytes;
}

export function decodeJsonPacket(bytes) {
    if (bytes.length < PREFIX_SIZE) {
        throw new PacketError('invalid_packet', 'Packet is too short');
    }

    const minor = bytes[1];
    if (minor !== PAN_ENCODING_JSON.minor) {
        throw new PacketError('unsupported_version', `Unsupported JSON minor version: ${minor}`);
    }

    // `bytes` may be a window into a larger buffer, so the view needs its offset.
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const packetLength = view.getUint16(2);
    const headerLength = view.getUint16(4);
    const payloadStart = PREFIX_SIZE + headerLength;

    if (packetLength !== bytes.length) {
        throw new PacketError('invalid_packet', 'Packet length does not match its header');
    }
    // Checked before parsing, so that nobody can make us parse a huge document.
    if (headerLength > MAX_JSON_ENVELOPE_SIZE) {
        throw new PacketError('too_large', `JSON header is over the limit of ${MAX_JSON_ENVELOPE_SIZE} bytes`);
    }
    if (payloadStart > bytes.length) {
        throw new PacketError('invalid_packet', 'JSON header is longer than the packet');
    }

    const receivedHeader = parseHeader(bytes.subarray(PREFIX_SIZE, payloadStart));
    const header = normalizeHeader(receivedHeader);
    rejectNodeOnlyType(header.type);

    // normalizeHeader is more forgiving than the JSON format, for the sake of
    // callers that are building a packet. A received header must be complete:
    // the type is a name, and the message ID is the one the sender chose.
    if (typeof receivedHeader.type !== 'string') {
        throw new PacketError('unknown_type', 'type must be a name in the JSON format');
    }
    if (!receivedHeader.msg_id) {
        throw new PacketError('invalid_packet', 'msg_id is missing');
    }

    const payload = bytes.subarray(payloadStart);
    checkSize(header.type, payload.length, packetLength);

    return { version: { ...PAN_ENCODING_JSON }, ...header, payload };
}

function parseHeader(headerBytes) {
    try {
        const text = new TextDecoder().decode(headerBytes);
        return JSON.parse(text);
    } catch {
        throw new PacketError('invalid_packet', 'The header is not valid JSON');
    }
}

function rejectNodeOnlyType(type) {
    if (isNodeOnlyType(type)) {
        throw new PacketError('invalid_packet', `A ${type} packet cannot use the JSON format`);
    }
}
