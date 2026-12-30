// packetTypes.js
//
// The kinds of packet in PAN, and what the `to` address of each one holds.

/**
 * Packet types by name, with the number that a binary packet uses.
 *
 * Numbers from 0x80 up are "node-only": nodes send them to each other, and
 * they are never delivered to an actor.
 */
export const PACKET_TYPES = {
    control: 0x00,
    direct: 0x01,
    broadcast: 0x02,

    node_control: 0x80,
    routing: 0x81,
    sealed: 0x82,
    failure_notice: 0x83,
    ping_request: 0x84,
    ping_response: 0x85
};

const NODE_ONLY_BIT = 0x80;

/**
 * Returns the name of a packet type given as a name or a number,
 * or null if there is no such type.
 */
export function packetTypeName(type) {
    for (const [name, number] of Object.entries(PACKET_TYPES)) {
        if (type === name || type === number) {
            return name;
        }
    }
    return null;
}

/** Takes a name or a number. False for a type that does not exist. */
export function isNodeOnlyType(type) {
    const name = packetTypeName(type);
    if (name === null) {
        return false;
    }
    return (PACKET_TYPES[name] & NODE_ONLY_BIT) !== 0;
}

/**
 * Every destination is two IDs, but what they mean depends on the type.
 * Returns the names of the two fields in `packet.to`, in the order in which
 * a binary packet stores them.
 */
export function destinationFields(typeName) {
    switch (typeName) {
        case 'broadcast':
            return ['group_id', 'message_type'];

        // A sealed packet hides which actor it is for. The space for the
        // connection ID holds the ID of the key it was sealed to instead.
        case 'sealed':
            return ['node_id', 'key_id'];

        default:
            return ['node_id', 'conn_id'];
    }
}
