// Checks the published examples in vectors.json. Another implementation of PAN
// can use the same file to check that it produces the same bytes.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { encodePacket, decodePacket } from '../index.js';

const file = new URL('./vectors.json', import.meta.url);
const { valid, invalid } = JSON.parse(fs.readFileSync(file, 'utf8'));

describe('Test vectors', () => {
    for (const { description, packet, payload_hex: payloadHex, bytes_hex: bytesHex } of valid) {
        const bytes = new Uint8Array(Buffer.from(bytesHex, 'hex'));
        const fullPacket = { ...packet, payload: new Uint8Array(Buffer.from(payloadHex, 'hex')) };

        it(`encodes ${description}`, () => {
            assert.deepEqual(encodePacket(fullPacket), bytes);
        });

        it(`decodes ${description}`, () => {
            assert.deepEqual(decodePacket(bytes), fullPacket);
        });
    }

    for (const { description, bytes_hex: bytesHex, error } of invalid) {
        it(`rejects ${description}`, () => {
            assert.throws(() => decodePacket(Buffer.from(bytesHex, 'hex')), { code: error });
        });
    }
});
