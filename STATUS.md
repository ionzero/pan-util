# pan-util

Shared encoding, validation and constants for PAN.

**Phases:** 1 foundations · 2 handshake · 3 actor features · 4 routing · 5 whole-system · 6 cleanup · 7 packaging · 8 release candidate.
`size:` is s, m or l, and is a rough guess.

Some items need items in the other repos. Use the shared `pstatus.conf` so that pstatus can see them.

---
2026-12-26 DONE: Make packet types consistent and binary encoding round-trip id:UTIL-TYPES phase:1 type:bug size:m done:2026-12-26

- The JSON side says `direct`, the binary side says `directed`. The spec uses `direct`.
- A string type such as `broadcast` encodes in binary as `control`.
- A decoded packet cannot be encoded again: decoding returns `node_id`/`conn_id` or `group_id`/`message_type`, encoding wants `id`/`sub_id`.

- [x] One name per type
- [x] String and numeric types both encode correctly, unknown ones throw
- [x] encode(decode(x)) equals x for every type

---
2026-12-26 DONE: Add the 1.0 packet types and flags id:UTIL-CONST phase:1 needs:UTIL-TYPES size:s done:2026-12-26

See `pan-node/docs/Routing.md` and `SealedMessages.md`.

- [x] Node-only types: `0x80` node control, `0x81` routing, `0x82` sealed, `0x83` failure notice, `0x84` ping request, `0x85` ping response
- [x] Flags: bit 0 `DO_NOT_ROUTE`, bit 1 `NOTIFY_ON_FAIL`
- [x] Failure reasons: `no_route`, `ttl_expired`, `no_actor`, `no_key`
- [x] Packets up to 24 KiB. Data of an app up to 16 KiB, and 80 bytes more when sealed

---
2026-12-26 DONE: Tighten packet validation id:UTIL-VALID phase:1 needs:UTIL-CONST type:bug size:s done:2026-12-26

- [x] UUIDs must be hex. Non-hex ones are accepted now, and turn into zeros in binary
- [x] `spread` and `flags` must be integers from 0 to 255. `spread: "junk"` is accepted now
- [x] Reject node-only types in JSON packets
- [x] Remove validators nothing uses (special actors, `peer_control`)
- [x] Remove leftover debug variables in `transportEncoding.js`

---
2026-12-26 DONE: Write a test suite for pan-util id:UTIL-TESTS phase:1 needs:UTIL-VALID type:test size:m done:2026-12-26

There are no tests today. Other implementations will need the test vectors too.

- [x] Encoding and decoding of every type, in both formats
- [x] Size limits, truncated and corrupted packets
- [x] Published test vectors: known packets with their exact bytes
- [x] `npm test` runs it

---
2026-12-26 DONE: Split transportEncoding.js into files of 200 lines or less id:UTIL-SPLIT phase:6 needs:UTIL-TESTS type:cleanup size:s done:2026-12-26

It is 426 lines. Binary, JSON and UUID helpers are natural pieces.

---
2026-12-26 TODO: Prepare the pan-util 1.0.0 package id:UTIL-PKG phase:7 needs:UTIL-TESTS type:release size:s

- [x] Name it `@ionzero/pan-util`, which is what the other repos import. The unscoped name `pan-util` on npm is already at 1.0.1
- [x] Version 1.0.0, not 3.0.0
- [x] License it LGPL-2.1: add the LICENSE file (there is none) and change `package.json`, which says BSD-3-Clause
- [x] Drop the unused `ws` dependency
- [x] Update the README
- [ ] Publish it to npm
