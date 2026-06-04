// validators.js
// PAN fast packet validators
// 
// These validators enforce basic syntactic correctness of incoming packets
// They are designed to be very fast: fail early, no allocations, minimal branching.
//
// Usage:
// - First call the appropriate validateIncomingXMessage(msg)
//   - validateIncomingActorMessage(msg)
//   - validateIncomingActorMessage(msg, localNodeId)
//   - validateIncomingPeerMessage(msg)
// - These return `true` (valid) or `false` (invalid)
// - If invalid, immediately close the connection.
import constants from './constants.js';

const MAX_TTL = 255;
const MIN_TTL = 0;

let FORCE_DEBUGGING = false;

export function enableValidationDebugging(true_or_false) {
    FORCE_DEBUGGING = true_or_false;
}

// Ultra-fast "looks like a UUID" checker
export function isFastUuid(str) {
    return typeof str === 'string' &&
           str.length === 36 &&
           str[8] === '-' &&
           str[13] === '-' &&
           str[18] === '-' &&
           str[23] === '-';
}

// --- Universal basic field validation ---
// This is meant to do a basic validation on a packet and fail
// as quickly as possible with as little overhead as possible.
export function isValidBaseFields(msg, { fromActor = false } = {}) {
    FORCE_DEBUGGING && console.log('msg check');
    if (typeof msg !== 'object' || msg === null) return false;
    FORCE_DEBUGGING && console.log('msg_id check');
    if (!isFastUuid(msg.msg_id)) return false;
    FORCE_DEBUGGING && console.log('msg from object check');
    if (typeof msg.from !== 'object' || msg.from === null) return false;
    FORCE_DEBUGGING && console.log('msg from node_id check');
    if (!isFastUuid(msg.from.node_id)) return false;
    FORCE_DEBUGGING && console.log('msg from conn_id check');
    if (typeof msg.from.conn_id !== 'string') return false;

    FORCE_DEBUGGING && console.log('msg ttl check');
    const ttl = Number(msg.ttl);
    if (!Number.isInteger(ttl) || ttl < MIN_TTL || ttl > MAX_TTL) return false;
    // control messages from actors should never have a ttl greater than 1.
    if (fromActor && msg.type == 'control' && ttl > 1) return false;

    FORCE_DEBUGGING && console.log('ran the gauntlet');
    return true;
}

export function validateRequiredFieldsByType(msg, payload, fromActor) {
    const baseValid = isValidBaseFields(msg, { fromActor: fromActor })

    if (!baseValid) {
        return false;
    }

    FORCE_DEBUGGING && console.log("type check", msg.type);
    if (!constants.VALID_ACTOR_MESSAGE_TYPES.includes(msg.type)) return false;

    switch (msg.type) {
        case 'direct':
            if (!msg.to || !isFastUuid(msg.to.node_id)) return false;
            if (!isFastUuid(msg.to.conn_id)) return false;
            return true;

        case 'broadcast':
            if (!msg.to || !isFastUuid(msg.to.group_id)) return false;
            if (!msg.to || !isFastUuid(msg.to.message_type)) return false;
            return true;

        case 'control':
            if (!msg.to || !isFastUuid(msg.to.node_id)) return false;
            if (!isFastUuid(msg.to.conn_id)) return false;
            if (!payload) return false;
            return true; 

        default:
            return false;
    }
}

// --- Actor-specific validation ---
export function validateActorMessage(msg) {
    if (!constants.VALID_ACTOR_MESSAGE_TYPES.includes(msg.type)) return false;

    switch (msg.type) {
        case 'direct':
            if (!msg.to || !isFastUuid(msg.to.node_id)) return false;
            if (typeof msg.to.conn_id !== 'string') return false;
            return true;

        case 'broadcast':
            if (!msg.to || !isFastUuid(msg.to.group_id)) return false;
            if (!msg.to || !isFastUuid(msg.to.message_type)) return false;
            return true;

        case 'control':
            if (!msg.payload) return false;
            return true; 

        default:
            return false;
    }
}

// --- Special actor-specific validation ---
export function validateSpecialActorMessage(msg, localNodeId) {
    if (!constants.VALID_ACTOR_MESSAGE_TYPES.includes(msg.type)) return false;

    switch (msg.type) {
        case 'direct':
            if (!msg.to || typeof msg.to.node_id !== 'string' || !isFastUuid(msg.to.node_id)) return false;
            if (typeof msg.to.conn_id !== 'string') return false;
            if (msg.to.node_id !== localNodeId || msg.to.conn_id !== localNodeId) return false;
            return true;

        case 'broadcast':
            if (!msg.to || typeof msg.to.group_id !== 'string' || !isFastUuid(msg.to.group_id)) return false;
            return true;

        case 'actor_control':
            return true; // No extra fields required

        default:
            return false;
    }
}

// --- Peer-specific validation ---
export function validateNodeMessage(msg) {
    if (!constants.VALID_NODE_MESSAGE_TYPES.includes(msg.type)) return false;

    // No extra peer fields beyond base validation at this time
    return true;
}

// --- Public functions for fast validation of incoming messages ---

export function validateMessageFromActor(msg) {
    return isValidBaseFields(msg, { fromActor: true }) &&
           validateActorMessage(msg);
}

export function validateMessageToActor(msg) {
    return isValidBaseFields(msg, { fromActor: false }) &&
           validateActorMessage(msg);
}

export function validateMessageFromSpecialActor(msg, localNodeId) {
    return isValidBaseFields(msg, { fromActor: true }) &&
           validateSpecialActorMessage(msg, localNodeId);
}

export function validateMessageToSpecialActor(msg, localNodeId) {
    return isValidBaseFields(msg, { fromActor: false }) &&
           validateSpecialActorMessage(msg, localNodeId);
}

export function validateIncomingNodeMessage(msg) {
    return isValidBaseFields(msg, { fromActor: false }) &&
           validateNodeMessage(msg);
}

export default {
    isFastUuid,
    isValidBaseFields,
    validateActorMessage,
    validateNodeMessage,
    validateMessageFromActor,
    validateMessageToActor,
    validateMessageFromSpecialActor,
    validateMessageToSpecialActor,
    validateIncomingNodeMessage,
    validateRequiredFieldsByType,
    enableValidationDebugging
};
