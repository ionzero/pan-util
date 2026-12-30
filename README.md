# @ionzero/pan-util

`pan-util` is a small collection of low-level utilities shared by PAN core components. It exists primarily to support `pan-actor` and `pan-node`, but is published as a standalone package to enable protocol-level integration and advanced use cases.

This package is intentionally minimal, dependency-light, and usable in both Node.js and browser environments.

## Important note for PAN app developers

If you are building a PAN application, you almost certainly want **`@ionzero/pan-actor`**, not this package.

`pan-util` does **not** manage connections, groups, identity, authentication, or actor lifecycle.
Those higher-level concerns are handled by `pan-actor`.

`pan-util` is meant for shared infrastructure and low-level protocol work.

## What this package is (and is not)

**pan-util is:**

* A shared support library used by PAN core components
* Focused on protocol encoding, decoding, validation, and constants
* Environment-agnostic (Node.js and browser compatible)
* Small, explicit, and intentionally unopinionated

**pan-util is not:**

* An application-facing PAN API
* A WebSocket or networking library
* An actor or node implementation
* A replacement for `pan-actor`

## Why pan-util exists

This package exists to:

* Avoid duplication between PAN actors and PAN nodes
* Keep protocol logic centralized and consistent
* Provide a clean boundary between protocol mechanics and higher-level behavior
* Allow advanced users to integrate with PAN at the wire/protocol layer

Most PAN users will never need to install this directly. That is by design.

## When you might use pan-util directly

You may want to use `pan-util` if:

* You are implementing a custom or experimental PAN actor
* You want to speak PAN protocol directly over WebSockets
* You are building tooling that inspects, relays, or proxies PAN traffic
* You want to decode PAN messages without pulling in `pan-actor`

If none of the above apply, you should likely be using `@ionzero/pan-actor`.

## Usage

```js
import { encodePacket, decodePacket, PAN_ENCODING_BINARY } from '@ionzero/pan-util';

const bytes = encodePacket({
    version: PAN_ENCODING_BINARY,
    type: 'broadcast',
    ttl: 8,
    from: { node_id, conn_id },
    to: { group_id, message_type },
    payload: new Uint8Array([1, 2, 3])
});

const packet = decodePacket(bytes);
```

### Packets

* `encodePacket(packet)` returns a `Uint8Array`.
* `decodePacket(data)` takes a `Uint8Array`, a `Buffer` or an `ArrayBuffer`.
* `isValidActorPacket(packet)` returns true or false.

There are two formats, chosen with `version`: `PAN_ENCODING_BINARY` and `PAN_ENCODING_JSON`. A decoded packet has the same fields in both. Nodes use only binary with each other. Actors may use either.

**A received payload is always bytes.** PAN does not know what they mean. When sending, a payload that is not bytes is sent as JSON text, as a convenience. If you know that a packet contains JSON, `decodeJsonPayload(packet)` decodes it.

### Errors

An invalid packet throws a `PacketError`. Its `code` is `invalid_packet`, `too_large`, `unknown_type` or `unsupported_version`.

### Handshake

These create and check the tokens described in `Handshake.md`. Actors and nodes both use them.

* `createHeloToken` and `verifyHeloToken`: a node proves who it is.
* `isLinkVerified`: whether the connection really leads to that node.
* `createLoginToken` and `verifyLoginToken`: an actor or a node logs in.
* `nodeIdForUrn(urn)`: the ID that belongs to a node's URN.

A token that is not valid gives a `HandshakeError`.

### Dead connections

`KeepAlive` tells you when to ping, and when the other side has been silent for too long.

### Packet types, flags and IDs

* `PACKET_TYPES`, `packetTypeName(type)`, `isNodeOnlyType(type)`
* `destinationFields(typeName)`: which two IDs a packet type has in `to`
* `FLAGS`, `FAILURE_REASONS`
* `NULL_ID`, `isNullId(id)`, `isValidId(value)`, `uuidToBytes(uuid)`, `bytesToUuid(bytes)`
* Size limits: `MAX_PACKET_SIZE` is 24 KiB for a whole packet, and `MAX_PAYLOAD_SIZE` is 16 KiB for an app's data

## Implementing PAN in another language

`test/vectors.json` has example packets with their exact bytes, and invalid ones with the expected error. The packet format is described in `packet_structure.md` and `WireFormats.md` in the `docs` folder of `pan-node`.

## Relationship to other PAN packages

* `@ionzero/pan-actor` — High-level API for building PAN applications
* `@ionzero/pan-node` — PAN network node implementation
* `@ionzero/pan-util` — Shared low-level utilities used by both

These packages are designed as layers. Most developers should interact only with `pan-actor`.

## Stability and versioning

`pan-util` tracks the PAN protocol. Public exports are stable within a major version, but internal behavior may evolve as the protocol evolves.

Only the explicitly exported APIs should be considered supported.

## License

LGPL-2.1. You can use this library in any application. If you distribute a changed version of the library itself, you must share those changes.
