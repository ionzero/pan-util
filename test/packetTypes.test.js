import assert from 'node:assert/strict';
import { PACKET_TYPES, packetTypeName, isNodeOnlyType, destinationFields } from '../index.js';

describe('Packet types', () => {
    it('finds every type by its name and by its number', () => {
        for (const [name, number] of Object.entries(PACKET_TYPES)) {
            assert.equal(packetTypeName(name), name);
            assert.equal(packetTypeName(number), name);
        }
    });

    it('returns null for types that do not exist', () => {
        for (const type of [0x03, 0x7F, 0x86, 0xFF, -1, 1.5, 'directed', 'Direct', '1', '', null, undefined]) {
            assert.equal(packetTypeName(type), null, `for ${type}`);
        }
    });

    it('is not fooled by the names of built-in object properties', () => {
        assert.equal(packetTypeName('constructor'), null);
        assert.equal(packetTypeName('__proto__'), null);
    });

    it('treats exactly the types from 0x80 up as node-only', () => {
        for (const [name, number] of Object.entries(PACKET_TYPES)) {
            assert.equal(isNodeOnlyType(name), number >= 0x80, name);
        }
        assert.equal(isNodeOnlyType('unknown'), false);
    });

    it('names the destination fields of each kind of packet', () => {
        assert.deepEqual(destinationFields('direct'), ['node_id', 'conn_id']);
        assert.deepEqual(destinationFields('broadcast'), ['group_id', 'message_type']);
        assert.deepEqual(destinationFields('sealed'), ['node_id', 'key_id']);
    });
});
