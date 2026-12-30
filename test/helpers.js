import assert from 'node:assert/strict';
import { PacketError, PAN_ENCODING_BINARY, PAN_ENCODING_JSON } from '../index.js';

export const NODE_A = 'aaaaaaaa-0000-4000-8000-000000000001';
export const NODE_B = 'bbbbbbbb-0000-4000-8000-000000000002';
export const CONN_A = 'cccccccc-0000-4000-8000-000000000003';
export const CONN_B = 'dddddddd-0000-4000-8000-000000000004';
export const GROUP = 'eeeeeeee-0000-4000-8000-000000000005';
export const MESSAGE_TYPE = 'ffffffff-0000-4000-8000-000000000006';
export const KEY = '12345678-0000-4000-8000-000000000007';
export const MESSAGE_ID = '99999999-0000-4000-8000-000000000008';

export const FORMATS = [
    { name: 'binary', version: PAN_ENCODING_BINARY },
    { name: 'JSON', version: PAN_ENCODING_JSON }
];

// A valid destination for each type of packet.
export function destinationFor(type) {
    if (type === 'broadcast') {
        return { group_id: GROUP, message_type: MESSAGE_TYPE };
    }
    if (type === 'sealed') {
        return { node_id: NODE_B, key_id: KEY };
    }
    return { node_id: NODE_B, conn_id: CONN_B };
}

// A valid packet of the given type. `changes` replaces some of its fields.
export function makePacket(type, version, changes = {}) {
    return {
        version,
        type,
        ttl: 1,
        spread: 0,
        flags: 0,
        from: { node_id: NODE_A, conn_id: CONN_A },
        to: destinationFor(type),
        msg_id: MESSAGE_ID,
        payload: new Uint8Array([1, 2, 3]),
        ...changes
    };
}

// Asserts that an action fails with a PacketError that has the given code.
export function assertPacketError(action, code) {
    assert.throws(action, (error) => {
        assert.ok(error instanceof PacketError, `expected a PacketError, got ${error}`);
        assert.equal(error.code, code, error.message);
        return true;
    });
}
