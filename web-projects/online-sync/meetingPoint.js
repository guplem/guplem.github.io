// Where two devices find each other, knowing nothing but the room code.
//
// Several public MQTT brokers carry the same small messages, so one broker
// that is down stops nobody. The room code is a random secret that travels
// only in the link. It gives both sides two things, and the broker neither:
//
//   the topic   a hash of the code: a stranger cannot guess it, and seeing
//               it does not reveal the code
//   the key     AES-GCM, so the broker carries bytes it cannot read or forge
//
// Only connection details pass through here. Once two devices are
// connected, the game's messages travel directly between them (peer.js).

import { connectBroker } from "./mqtt.js";

/**
 * Public test brokers, run by other people, free and without an account.
 * They promise nothing, so there are three. "public" / "public" is the
 * login shiftr.io publishes for everybody; it is not a secret.
 */
export const DEFAULT_BROKERS = [
  { url: "wss://broker.emqx.io:8084/mqtt" },
  { url: "wss://public.cloud.shiftr.io/mqtt", username: "public", password: "public" },
  { url: "wss://test.mosquitto.org:8081/mqtt" },
];

const CODE_SHAPE = /^[A-Za-z0-9_-]{22}$/;
const IV_BYTES = 12;
const REMEMBERED = 200;

/** A new room's code: 16 random bytes, as 22 characters that are safe in a link. */
export function newRoomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/**
 * Opens the meeting point of one room.
 *
 * @param {object} options
 * @param {string} options.app - Keeps two games apart, even with one code.
 * @param {string} options.code - From newRoomCode().
 * @param {(message: any) => void} options.onMessage - Everybody else's messages, once each.
 * @param {(isOpen: boolean) => void} [options.onStatus] - Whether at least one broker answers.
 * @param {object[]} [options.brokers]
 * @param {Function} [options.WebSocketImpl]
 * @throws {Error} When the code is not a whole room code.
 */
export async function openMeetingPoint({ app, code, onMessage, onStatus = () => {}, brokers = DEFAULT_BROKERS, WebSocketImpl }) {
  if (!CODE_SHAPE.test(code)) throw new Error("This room code is not complete.");
  const topic = `online-sync/${hex(await digest(`topic|${app}|${code}`)).slice(0, 40)}`;
  const key = await crypto.subtle.importKey("raw", await digest(`key|${app}|${code}`), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);

  const seen = new Set(); // the IVs already handled: each broker brings its own copy
  const remember = (id) => {
    if (seen.has(id)) return false;
    seen.add(id);
    if (seen.size > REMEMBERED) seen.delete(seen.values().next().value);
    return true;
  };

  let closed = false;
  let wasOpen = false;
  const isOpen = () => connections.some((c) => c.isOpen);
  const receive = async (payload) => {
    if (payload.length <= IV_BYTES) return;
    const iv = payload.slice(0, IV_BYTES);
    if (!remember(hex(iv))) return;
    let message;
    try {
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, payload.slice(IV_BYTES));
      message = JSON.parse(new TextDecoder().decode(plain));
    } catch {
      return; // not written by anybody who holds the code
    }
    if (!closed) onMessage(message);
  };

  const connections = [];
  brokers.forEach((broker) =>
    connections.push(
      connectBroker({
        broker,
        topic,
        WebSocketImpl,
        onMessage: receive,
        onStatus: () => {
          if (closed || isOpen() === wasOpen) return;
          wasOpen = !wasOpen;
          onStatus(wasOpen);
        },
      }),
    ),
  );

  return {
    topic,
    get isOpen() {
      return isOpen();
    },
    async send(message) {
      const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
      remember(hex(iv)); // our own message comes back too
      const plain = new TextEncoder().encode(JSON.stringify(message));
      const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
      const payload = new Uint8Array([...iv, ...sealed]);
      connections.forEach((c) => c.publish(payload));
    },
    wake() {
      connections.forEach((c) => c.wake());
    },
    close() {
      closed = true;
      connections.forEach((c) => c.close());
    },
  };
}

const digest = async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
