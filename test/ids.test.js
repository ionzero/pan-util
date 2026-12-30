import assert from 'node:assert/strict';
import { isValidId, isNullId, uuidToBytes, bytesToUuid, NULL_ID } from '../index.js';

describe('IDs', () => {
    const uuid = '00112233-4455-6677-8899-aabbccddeeff';
    const bytes = new Uint8Array([
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff
    ]);

    it('converts a UUID to its bytes', () => {
        assert.deepEqual(uuidToBytes(uuid), bytes);
    });

    it('converts bytes to a UUID, keeping leading zeros', () => {
        assert.equal(bytesToUuid(bytes), uuid);
    });

    it('converts upper-case UUIDs to the same bytes', () => {
        assert.deepEqual(uuidToBytes(uuid.toUpperCase()), bytes);
    });

    it('accepts the null ID, which has no UUID version', () => {
        assert.equal(isValidId(NULL_ID), true);
        assert.deepEqual(uuidToBytes(NULL_ID), new Uint8Array(16));
    });

    it('recognizes only the null ID as null', () => {
        assert.equal(isNullId(NULL_ID), true);
        assert.equal(isNullId(uuid), false);
        assert.equal(isNullId(undefined), false);
    });

    const invalidIds = {
        'letters that are not hex': 'zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz',
        'no dashes': '00112233445566778899aabbccddeeff',
        'dashes in the wrong places': '001122334-455-6677-8899-aabbccddeeff',
        'one digit too few': '00112233-4455-6677-8899-aabbccddeef',
        'one digit too many': '00112233-4455-6677-8899-aabbccddeefff',
        'a trailing newline': `${uuid}\n`,
        'an empty string': '',
        'null': null,
        'undefined': undefined,
        'a number': 42,
        'an object that prints as a UUID': { toString: () => uuid }
    };

    for (const [description, value] of Object.entries(invalidIds)) {
        it(`rejects ${description}`, () => {
            assert.equal(isValidId(value), false);
            assert.throws(() => uuidToBytes(value), TypeError);
        });
    }

    it('rejects anything but 16 bytes', () => {
        assert.throws(() => bytesToUuid(new Uint8Array(15)), TypeError);
        assert.throws(() => bytesToUuid(new Uint8Array(17)), TypeError);
        assert.throws(() => bytesToUuid([...bytes]), TypeError);
    });
});
