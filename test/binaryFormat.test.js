import assert from 'node:assert/strict';
import {
    encodePacket, decodePacket, PAN_ENCODING_BINARY,
    MAX_SEALED_PAYLOAD_SIZE, ROUTING_ENVELOPE_SIZE
} from '../index.js';
import { makePacket, assertPacketError } from './helpers.js';

describe('Binary format', () => {
    it('adds 88 bytes to the payload', () => {
        const packet = makePacket('direct', PAN_ENCODING_BINARY, { payload: new Uint8Array(10) });
        assert.equal(encodePacket(packet).length, ROUTING_ENVELOPE_SIZE + 10);
    });

    it('rejects a type number that is not defined, with its own error code', () => {
        const bytes = encodePacket(makePacket('direct', PAN_ENCODING_BINARY));
        bytes[6] = 0x86;
        assertPacketError(() => decodePacket(bytes), 'unknown_type');
    });

    it('allows a sealed packet 80 bytes more, and no more than that', () => {
        const largest = makePacket('sealed', PAN_ENCODING_BINARY, {
            payload: new Uint8Array(MAX_SEALED_PAYLOAD_SIZE)
        });
        assert.equal(decodePacket(encodePacket(largest)).payload.length, 16 * 1024 + 80);

        const tooLarge = makePacket('sealed', PAN_ENCODING_BINARY, {
            payload: new Uint8Array(MAX_SEALED_PAYLOAD_SIZE + 1)
        });
        assertPacketError(() => encodePacket(tooLarge), 'too_large');
    });

    it('rejects a sealed-size payload on a packet that says it is something else', () => {
        const bytes = encodePacket(makePacket('sealed', PAN_ENCODING_BINARY, {
            payload: new Uint8Array(MAX_SEALED_PAYLOAD_SIZE)
        }));
        bytes[6] = 0x01;
        assertPacketError(() => decodePacket(bytes), 'too_large');
    });
});
