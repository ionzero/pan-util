// constants.js
//
// Values that every PAN implementation has to agree on. They come from
// packet_structure.md, WireFormats.md and Routing.md in the pan-node docs.

// The all-zero ID. It means "no particular connection", or "not known yet".
export const NULL_ID = '00000000-0000-0000-0000-000000000000';

// The group in which SuperActors talk to each other. Actors cannot use it.
export const CONTROL_GROUP_ID = NULL_ID;

/* ------------------------------------------------------------------ *
 * Sizes, in bytes
 * ------------------------------------------------------------------ */

// Largest packet, header included, in either format. This is more than an app's
// largest message needs. The rest is for PAN's own messages, such as a login with
// the tokens of everyone who vouches for the actor, or a table of routes.
export const MAX_PACKET_SIZE = 24 * 1024;

// Length of the fixed header of a binary packet.
export const ROUTING_ENVELOPE_SIZE = 88;

// Longest JSON header allowed in a JSON packet.
export const MAX_JSON_ENVELOPE_SIZE = 442;

// Largest payload that an app can send, to a group or to another actor.
export const MAX_PAYLOAD_SIZE = 16 * 1024;

// What sealing adds to a payload: a 32-byte public key, two 16-byte
// connection IDs and a 16-byte authentication tag.
export const SEALING_OVERHEAD = 80;

// Sealed packets are allowed this much, so that sealing the largest valid
// message never makes it too large to send.
export const MAX_SEALED_PAYLOAD_SIZE = MAX_PAYLOAD_SIZE + SEALING_OVERHEAD;

/* ------------------------------------------------------------------ *
 * Packet formats
 * ------------------------------------------------------------------ */

// The first byte of every packet says which format the rest is in.
// Nodes use only the binary format with each other. Actors may use either.
export const PAN_ENCODING_BINARY = { major: 0x01, minor: 0x00 };
export const PAN_ENCODING_JSON = { major: 0x7B, minor: 0x00 };

/* ------------------------------------------------------------------ *
 * Flags
 * ------------------------------------------------------------------ */

// Each flag is one bit of the packet's `flags` byte. Combine them with `|`.
export const FLAGS = {
    // Do not forward this packet beyond the node that receives it.
    DO_NOT_ROUTE: 0x01,
    // Tell the sender if this direct message cannot be delivered.
    NOTIFY_ON_FAIL: 0x02,
    // From a SuperActor, and only for SuperActors. Nodes set this, and never
    // accept it from an ordinary actor.
    PRIVILEGED: 0x04
};

/* ------------------------------------------------------------------ *
 * Reasons in a failure notice
 * ------------------------------------------------------------------ */

export const FAILURE_REASONS = {
    no_route: 1,
    ttl_expired: 2,
    no_actor: 3,
    no_key: 4,
    queue_full: 5
};
