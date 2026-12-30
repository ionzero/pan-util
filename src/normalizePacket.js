// normalizePacket.js
//
// Checks a packet's header, and brings it into one standard form.
//
// Both formats use this, when encoding and when decoding. That is what makes a
// packet look the same whichever format it arrived in, and it means there is
// only one place where the rules for a valid header are written down.

import { v4 as uuidv4 } from 'uuid';
import { PacketError } from './errors.js';
import { isValidId } from './ids.js';
import { packetTypeName, destinationFields } from './packetTypes.js';

const MAX_BYTE = 255;

/**
 * Returns a new header with only the fields that PAN defines:
 *
 *   { type, ttl, spread, flags, from, to, msg_id }
 *
 * - `type` is always the name, even if the caller gave the number.
 * - Missing `spread` and `flags` become 0. A missing `msg_id` is created.
 * - IDs are in lower case. The same ID in different case would otherwise
 *   count as two different groups when it is used as a Map key.
 * - Unknown fields are left out, so that a node never passes them on.
 *
 * Throws a PacketError that says what is wrong with an invalid header.
 */
export function normalizeHeader(packet) {
    if (typeof packet !== 'object' || packet === null) {
        throw new PacketError('invalid_packet', 'A packet must be an object');
    }

    const type = packetTypeName(packet.type);
    if (type === null) {
        throw new PacketError('unknown_type', `Unknown packet type: ${packet.type}`);
    }

    const header = {
        type,
        ttl: checkByte('ttl', packet.ttl),
        spread: checkByte('spread', packet.spread ?? 0),
        flags: checkByte('flags', packet.flags ?? 0),
        from: checkAddress('from', packet.from, ['node_id', 'conn_id']),
        to: checkAddress('to', packet.to, destinationFields(type)),
        msg_id: checkId('msg_id', packet.msg_id ?? uuidv4())
    };

    // A control message is only ever between an actor and its own node.
    if (type === 'control' && header.ttl > 1) {
        throw new PacketError('invalid_packet', 'A control packet cannot have a ttl above 1');
    }

    return header;
}

function checkByte(fieldName, value) {
    if (!Number.isInteger(value) || value < 0 || value > MAX_BYTE) {
        throw new PacketError('invalid_packet', `${fieldName} must be an integer from 0 to 255`);
    }
    return value;
}

function checkId(fieldName, value) {
    if (!isValidId(value)) {
        throw new PacketError('invalid_packet', `${fieldName} must be a UUID`);
    }
    return value.toLowerCase();
}

function checkAddress(addressName, address, fieldNames) {
    if (typeof address !== 'object' || address === null) {
        throw new PacketError('invalid_packet', `${addressName} must be an object`);
    }

    const checkedAddress = {};
    for (const fieldName of fieldNames) {
        const fullName = `${addressName}.${fieldName}`;
        checkedAddress[fieldName] = checkId(fullName, address[fieldName]);
    }
    return checkedAddress;
}
