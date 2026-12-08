# Phone Cloner Architecture

Web dashboard + API + Android companion.
Pairing uses hashed short-lived tokens (never IMEI in URLs).
WebSocket `/ws` relays progress and WebRTC signaling within a migration session.
