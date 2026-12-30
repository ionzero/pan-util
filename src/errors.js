// errors.js

/**
 * Thrown when a packet cannot be encoded or decoded.
 *
 * `code` lets the caller react without reading the message text:
 *
 *   unsupported_version  the packet is in a format we do not know
 *   unknown_type         the packet type is not defined
 *   too_large            the payload or header is over its limit
 *   invalid_packet       anything else that breaks the packet format
 *
 * unknown_type is separate because it is not always a mistake. A node drops
 * a packet of an unknown type, which may come from a newer version of PAN,
 * but may disconnect a peer that sends broken packets.
 */
export class PacketError extends Error {
    constructor(code, message) {
        super(message);
        this.name = 'PacketError';
        this.code = code;
    }
}
