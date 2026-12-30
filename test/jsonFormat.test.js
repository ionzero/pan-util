import assert from 'node:assert/strict';
import { encodePacket, decodePacket, PAN_ENCODING_JSON, MAX_JSON_ENVELOPE_SIZE } from '../index.js';
import { makePacket, assertPacketError } from './helpers.js';

const PREFIX_SIZE = 6;

// Builds a packet by hand, so that a test can send headers the encoder refuses.
function packetWithHeader(headerText, payload = new Uint8Array(0)) {
    const header = new TextEncoder().encode(headerText);
    const bytes = new Uint8Array(PREFIX_SIZE + header.length + payload.length);
    const view = new DataView(bytes.buffer);
    bytes[0] = 0x7B;
    view.setUint16(2, bytes.length);
    view.setUint16(4, header.length);
    bytes.set(header, PREFIX_SIZE);
    bytes.set(payload, PREFIX_SIZE + header.length);
    return bytes;
}

function validHeader(changes = {}) {
    const { version, payload, ...header } = makePacket('direct', PAN_ENCODING_JSON);
    return JSON.stringify({ ...header, ...changes });
}

describe('JSON format', () => {
    it('sends the payload as raw bytes after the header', () => {
        const bytes = encodePacket(makePacket('direct', PAN_ENCODING_JSON));
        assert.deepEqual(bytes.slice(-3), new Uint8Array([1, 2, 3]));
    });

    it('decodes a header written by hand', () => {
        assert.equal(decodePacket(packetWithHeader(validHeader())).type, 'direct');
    });

    it('fits the largest possible header within the limit', () => {
        const packet = makePacket('broadcast', PAN_ENCODING_JSON, { ttl: 255, spread: 255, flags: 255 });
        const view = new DataView(encodePacket(packet).buffer);
        assert.ok(view.getUint16(4) <= MAX_JSON_ENVELOPE_SIZE);
    });

    it('refuses to send or receive node-only types', () => {
        assertPacketError(() => encodePacket(makePacket('routing', PAN_ENCODING_JSON)), 'invalid_packet');
        assertPacketError(() => decodePacket(packetWithHeader(validHeader({ type: 'routing' }))), 'invalid_packet');
    });

    it('requires the type to be a name when receiving', () => {
        assertPacketError(() => decodePacket(packetWithHeader(validHeader({ type: 1 }))), 'unknown_type');
    });

    it('requires a message ID when receiving, instead of inventing one', () => {
        assertPacketError(() => decodePacket(packetWithHeader(validHeader({ msg_id: undefined }))), 'invalid_packet');
        assertPacketError(() => decodePacket(packetWithHeader(validHeader({ msg_id: null }))), 'invalid_packet');
    });

    for (const headerText of ['', '{', 'null', '[]', '"text"', '42']) {
        it(`rejects the header ${JSON.stringify(headerText)}`, () => {
            assert.throws(() => decodePacket(packetWithHeader(headerText)), { name: 'PacketError' });
        });
    }

    it('rejects a header over the limit, even if it is valid JSON', () => {
        const padded = validHeader({ padding: 'x'.repeat(MAX_JSON_ENVELOPE_SIZE) });
        assertPacketError(() => decodePacket(packetWithHeader(padded)), 'too_large');
    });

    it('rejects a header length that goes past the end of the packet', () => {
        const bytes = packetWithHeader(validHeader());
        new DataView(bytes.buffer).setUint16(4, bytes.length - PREFIX_SIZE + 1);
        assertPacketError(() => decodePacket(bytes), 'invalid_packet');
    });

    it('is not confused by __proto__ in a header', () => {
        const header = validHeader().replace('{', '{"__proto__":{"ttl":9},');
        const decoded = decodePacket(packetWithHeader(header));
        assert.equal(decoded.ttl, 1);
        assert.equal({}.ttl, undefined);
    });
});
