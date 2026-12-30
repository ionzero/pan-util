// Rules that apply whichever format a packet is in.

import assert from 'node:assert/strict';
import {
    encodePacket, decodePacket, decodeJsonPayload, isValidActorPacket, isNodeOnlyType,
    PACKET_TYPES, FLAGS, PAN_ENCODING_BINARY, PAN_ENCODING_JSON, MAX_PAYLOAD_SIZE, MAX_PACKET_SIZE
} from '../index.js';
import { FORMATS, GROUP, MESSAGE_ID, makePacket, assertPacketError } from './helpers.js';

for (const { name: formatName, version } of FORMATS) {
    describe(`Packets in the ${formatName} format`, () => {
        const allTypes = Object.keys(PACKET_TYPES);
        const types = version === PAN_ENCODING_JSON
            ? allTypes.filter((type) => !isNodeOnlyType(type))
            : allTypes;

        for (const type of types) {
            it(`returns the same ${type} packet after encoding and decoding`, () => {
                const packet = makePacket(type, version);
                assert.deepEqual(decodePacket(encodePacket(packet)), packet);
            });

            it(`produces the same bytes when a decoded ${type} packet is encoded again`, () => {
                const bytes = encodePacket(makePacket(type, version));
                assert.deepEqual(encodePacket(decodePacket(bytes)), bytes);
            });
        }

        it('accepts a type given as a number', () => {
            const packet = makePacket('broadcast', version, { type: PACKET_TYPES.broadcast });
            assert.equal(decodePacket(encodePacket(packet)).type, 'broadcast');
        });

        it('keeps the highest ttl, spread and flags', () => {
            const changes = { ttl: 255, spread: 255, flags: 255 };
            const decoded = decodePacket(encodePacket(makePacket('direct', version, changes)));
            assert.deepEqual([decoded.ttl, decoded.spread, decoded.flags], [255, 255, 255]);
        });

        it('keeps combined flags', () => {
            const flags = FLAGS.DO_NOT_ROUTE | FLAGS.NOTIFY_ON_FAIL;
            const decoded = decodePacket(encodePacket(makePacket('direct', version, { flags })));
            assert.equal(decoded.flags, 0x03);
        });

        it('fills in spread, flags and a message ID when they are missing', () => {
            const changes = { spread: undefined, flags: undefined, msg_id: undefined };
            const decoded = decodePacket(encodePacket(makePacket('direct', version, changes)));
            assert.equal(decoded.spread, 0);
            assert.equal(decoded.flags, 0);
            assert.equal(isValidActorPacket(decoded), true);
        });

        it('gives IDs in lower case', () => {
            const to = { group_id: GROUP.toUpperCase(), message_type: GROUP.toUpperCase() };
            const decoded = decodePacket(encodePacket(makePacket('broadcast', version, { to })));
            assert.deepEqual(decoded.to, { group_id: GROUP, message_type: GROUP });
        });

        it('leaves out fields that PAN does not define', () => {
            const packet = makePacket('broadcast', version, { secret: 'x' });
            packet.from.ip_address = '10.0.0.1';
            const decoded = decodePacket(encodePacket(packet));
            assert.equal('secret' in decoded, false);
            assert.equal('ip_address' in decoded.from, false);
        });

        it('does not change the packet it is given', () => {
            const packet = makePacket('broadcast', version);
            const copy = structuredClone(packet);
            encodePacket(packet);
            assert.deepEqual(packet, copy);
        });

        const invalidFields = {
            'a missing ttl': { ttl: undefined },
            'a ttl of 256': { ttl: 256 },
            'a negative ttl': { ttl: -1 },
            'a fractional ttl': { ttl: 1.5 },
            'a ttl that is a string': { ttl: '8' },
            'a spread that is a string': { spread: 'junk' },
            'flags over one byte': { flags: 256 },
            'a msg_id that is not hex': { msg_id: 'zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz' },
            'a missing from': { from: undefined },
            'a null to': { to: null },
            'a from without a conn_id': { from: { node_id: GROUP } },
            'a to that belongs to another type': { to: { group_id: GROUP, message_type: GROUP } }
        };

        for (const [description, changes] of Object.entries(invalidFields)) {
            it(`rejects ${description}`, () => {
                const packet = makePacket('direct', version, changes);
                assertPacketError(() => encodePacket(packet), 'invalid_packet');
            });
        }

        it('rejects an unknown type', () => {
            const packet = makePacket('direct', version, { type: 'directed' });
            assertPacketError(() => encodePacket(packet), 'unknown_type');
        });

        it('rejects a control packet that could travel further than one node', () => {
            const packet = makePacket('control', version, { ttl: 2 });
            assertPacketError(() => encodePacket(packet), 'invalid_packet');
        });

        describe('payloads', () => {
            function sendAndReceive(payload) {
                const packet = makePacket('direct', version, { payload });
                return decodePacket(encodePacket(packet));
            }

            it('delivers bytes unchanged, including ones that are not text', () => {
                const payload = new Uint8Array([0x00, 0xFF, 0x7B, 0x80, 0x0A]);
                assert.deepEqual(sendAndReceive(payload).payload, payload);
            });

            it('sends an ArrayBuffer and other views as their bytes', () => {
                const expected = new Uint8Array([1, 2, 3, 4]);
                assert.deepEqual(sendAndReceive(expected.buffer).payload, expected);
                assert.deepEqual(sendAndReceive(new DataView(expected.buffer)).payload, expected);
            });

            it('sends only the visible part of a view into a larger buffer', () => {
                const window = new Uint8Array([9, 9, 1, 2, 9]).subarray(2, 4);
                assert.deepEqual(sendAndReceive(window).payload, new Uint8Array([1, 2]));
            });

            for (const value of [{ text: 'héllo 👋' }, [], 'text', 0, false]) {
                it(`sends ${JSON.stringify(value)} as JSON, and delivers it as bytes`, () => {
                    const received = sendAndReceive(value);
                    assert.ok(received.payload instanceof Uint8Array);
                    assert.deepEqual(decodeJsonPayload(received), value);
                });
            }

            it('sends no bytes when there is no payload', () => {
                assert.equal(sendAndReceive(undefined).payload.length, 0);
                assert.equal(sendAndReceive(null).payload.length, 0);
            });

            it('rejects values that JSON cannot represent', () => {
                assertPacketError(() => sendAndReceive(() => {}), 'invalid_packet');
            });

            it('accepts a payload of 16 KiB and rejects one byte more', () => {
                assert.equal(MAX_PAYLOAD_SIZE, 16 * 1024);
                const largest = new Uint8Array(MAX_PAYLOAD_SIZE);
                assert.equal(sendAndReceive(largest).payload.length, MAX_PAYLOAD_SIZE);

                const tooLarge = new Uint8Array(MAX_PAYLOAD_SIZE + 1);
                assertPacketError(() => sendAndReceive(tooLarge), 'too_large');
            });

            it('allows control messages to fill a packet of 24 KiB, and no more', () => {
                const headerSize = encodePacket(makePacket('control', version, { payload: null })).length;
                const largest = new Uint8Array(24 * 1024 - headerSize);
                const bytes = encodePacket(makePacket('control', version, { payload: largest }));
                assert.equal(bytes.length, MAX_PACKET_SIZE);
                assert.equal(decodePacket(bytes).payload.length, largest.length);

                const tooLarge = new Uint8Array(largest.length + 1);
                assertPacketError(() => encodePacket(makePacket('control', version, { payload: tooLarge })), 'too_large');
            });
        });

        describe('damaged data', () => {
            const bytes = encodePacket(makePacket('direct', version));

            it('rejects a packet cut short at any point', () => {
                for (let length = 1; length < bytes.length; length++) {
                    assertPacketError(() => decodePacket(bytes.slice(0, length)), 'invalid_packet');
                }
            });

            it('rejects a packet with extra bytes at the end', () => {
                const longer = new Uint8Array(bytes.length + 1);
                longer.set(bytes);
                assertPacketError(() => decodePacket(longer), 'invalid_packet');
            });

            it('rejects an unknown minor version', () => {
                const changed = bytes.slice();
                changed[1] = 1;
                assertPacketError(() => decodePacket(changed), 'unsupported_version');
            });

            it('only ever fails with a PacketError, whatever a sender changes', () => {
                // Every value in every byte of the header. A node decodes data
                // from strangers, so any other error could take it down.
                for (let position = 0; position < bytes.length; position++) {
                    for (let value = 0; value < 256; value++) {
                        const changed = bytes.slice();
                        changed[position] = value;
                        try {
                            decodePacket(changed);
                        } catch (error) {
                            assert.equal(error.name, 'PacketError', `byte ${position} = ${value}: ${error}`);
                        }
                    }
                }
            }).timeout(20000);
        });

        it('decodes a Buffer, an ArrayBuffer and a window into a larger buffer', () => {
            const packet = makePacket('direct', version);
            const bytes = encodePacket(packet);
            const larger = new Uint8Array(bytes.length + 20);
            larger.set(bytes, 7);

            const fromBuffer = decodePacket(Buffer.from(bytes));
            assert.deepEqual(fromBuffer, packet);
            assert.equal(Buffer.isBuffer(fromBuffer.payload), false);
            assert.deepEqual(decodePacket(bytes.buffer), packet);
            assert.deepEqual(decodePacket(larger.subarray(7, 7 + bytes.length)), packet);
        });
    });
}

describe('Choosing a format', () => {
    it('changes a packet from JSON to binary without changing anything else', () => {
        const fromJson = decodePacket(encodePacket(makePacket('broadcast', PAN_ENCODING_JSON)));
        const asBinary = { ...fromJson, version: PAN_ENCODING_BINARY };
        assert.deepEqual(decodePacket(encodePacket(asBinary)), makePacket('broadcast', PAN_ENCODING_BINARY));
    });

    it('rejects a packet without a known version', () => {
        assertPacketError(() => encodePacket({}), 'unsupported_version');
        assertPacketError(() => encodePacket(null), 'unsupported_version');
        assertPacketError(() => encodePacket(makePacket('direct', { major: 2 })), 'unsupported_version');
    });

    it('rejects data in an unknown format', () => {
        assertPacketError(() => decodePacket(new Uint8Array([0x02, 0x00])), 'unsupported_version');
        assertPacketError(() => decodePacket(new Uint8Array(0)), 'unsupported_version');
    });

    it('rejects data that is not bytes', () => {
        assert.throws(() => decodePacket('{"type":"direct"}'), TypeError);
        assert.throws(() => decodePacket(null), TypeError);
    });
});

describe('isValidActorPacket', () => {
    it('accepts the types that actors use and rejects node-only ones', () => {
        assert.equal(isValidActorPacket(makePacket('direct')), true);
        assert.equal(isValidActorPacket(makePacket('sealed')), false);
    });

    it('returns false instead of throwing', () => {
        assert.equal(isValidActorPacket(null), false);
        assert.equal(isValidActorPacket({ msg_id: MESSAGE_ID }), false);
    });
});
