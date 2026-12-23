// The smallest MQTT client that can pass a note between two browsers.
//
// MQTT is a protocol where clients publish messages on a named topic, and a
// "broker" (a public server somebody else runs) hands each one to everybody
// subscribed to that topic. Browsers reach a broker over a WebSocket. Two
// devices need it for one thing only: to swap their connection details
// before they talk directly (meetingPoint.js).
//
// This file speaks the part of MQTT 3.1.1 that needs: CONNECT, SUBSCRIBE and
// PUBLISH at QoS 0 ("at most once"), and PING. A lost message is fine,
// because room.js repeats its messages until it gets an answer.

const CONNECT = 1;
const CONNACK = 2;
const PUBLISH = 3;
const SUBACK = 9;
const KEEP_ALIVE_SECONDS = 60;
const PING_MS = 25000;
const MAX_RETRY_MS = 30000;

// ---------- Packets ----------

const utf8 = (text) => {
  const bytes = new TextEncoder().encode(text);
  return [bytes.length >> 8, bytes.length & 255, ...bytes];
};

function packet(firstByte, body) {
  const length = [];
  let rest = body.length;
  do {
    const more = rest > 127;
    length.push((rest % 128) | (more ? 128 : 0));
    rest = Math.floor(rest / 128);
  } while (rest > 0);
  return new Uint8Array([firstByte, ...length, ...body]);
}

export function connectPacket({ clientId, username, password, keepAliveSeconds }) {
  const flags = 0b10 | (username != null ? 0x80 : 0) | (password != null ? 0x40 : 0);
  return packet(CONNECT << 4, [
    ...utf8("MQTT"),
    4, // protocol level: 3.1.1
    flags,
    keepAliveSeconds >> 8,
    keepAliveSeconds & 255,
    ...utf8(clientId),
    ...(username != null ? utf8(username) : []),
    ...(password != null ? utf8(password) : []),
  ]);
}

export const subscribePacket = (topic, id) => packet(0x82, [id >> 8, id & 255, ...utf8(topic), 0]);
export const publishPacket = (topic, payload) => packet(PUBLISH << 4, [...utf8(topic), ...payload]);
const pingPacket = () => new Uint8Array([0xc0, 0]);

/**
 * Reads a stream of bytes that may cut or join packets anywhere.
 *
 * @param {(packet: { type: number, body: Uint8Array, topic?: string, payload?: Uint8Array }) => void} onPacket
 * @returns {(bytes: Uint8Array) => void}
 */
export function createReader(onPacket) {
  let kept = new Uint8Array(0);
  return (bytes) => {
    const all = new Uint8Array(kept.length + bytes.length);
    all.set(kept);
    all.set(bytes, kept.length);
    kept = all;
    for (;;) {
      let length = 0;
      let at = 1;
      let complete = false;
      while (at < kept.length && at <= 4) {
        const byte = kept[at];
        length += (byte & 127) * 128 ** (at - 1);
        at++;
        if (byte < 128) {
          complete = true;
          break;
        }
      }
      if (!complete || kept.length < at + length) return;
      const type = kept[0] >> 4;
      const body = kept.slice(at, at + length);
      kept = kept.slice(at + length);
      if (type === PUBLISH) {
        const topicEnd = 2 + ((body[0] << 8) | body[1]);
        onPacket({ type, body, topic: new TextDecoder().decode(body.subarray(2, topicEnd)), payload: body.slice(topicEnd) });
      } else {
        onPacket({ type, body });
      }
    }
  };
}

// ---------- A connection ----------

/**
 * Stays connected to one broker and subscribed to one topic, until close().
 *
 * @param {object} options
 * @param {{ url: string, username?: string, password?: string }} options.broker
 * @param {string} options.topic
 * @param {(payload: Uint8Array) => void} options.onMessage
 * @param {(isOpen: boolean) => void} [options.onStatus]
 * @param {Function} [options.WebSocketImpl]
 * @param {number} [options.retryMs] - The first wait before a new try; it doubles each time.
 * @param {number} [options.answerMs] - How long wake() waits for a sign of life.
 */
export function connectBroker({
  broker,
  topic,
  onMessage,
  onStatus = () => {},
  WebSocketImpl = globalThis.WebSocket,
  retryMs = 1000,
  answerMs = 3000,
}) {
  let socket = null;
  let isOpen = false;
  let closed = false;
  let tries = 0;
  let heardAt = 0;
  let retryTimer = null;
  let wakeTimer = null;

  const setOpen = (next) => {
    if (isOpen === next) return;
    isOpen = next;
    onStatus(next);
  };

  /** Leaves a socket behind for good, whatever state it is in. */
  const abandon = () => {
    const old = socket;
    socket = null;
    if (old) {
      old.onopen = old.onmessage = old.onclose = old.onerror = null;
      try {
        old.close();
      } catch {
        /* already gone */
      }
    }
    setOpen(false);
  };

  const retry = () => {
    abandon();
    clearTimeout(retryTimer);
    if (closed) return;
    retryTimer = setTimeout(dial, Math.min(retryMs * 2 ** tries++, MAX_RETRY_MS));
  };

  function dial() {
    clearTimeout(retryTimer);
    abandon();
    try {
      socket = new WebSocketImpl(broker.url, "mqtt");
    } catch {
      retry();
      return;
    }
    socket.binaryType = "arraybuffer";
    const read = createReader((p) => {
      if (p.type === CONNACK) {
        if (p.body[1] !== 0) retry(); // the broker said no
        else send(subscribePacket(topic, 1));
      } else if (p.type === SUBACK) {
        tries = 0;
        setOpen(true);
      } else if (p.type === PUBLISH && p.topic === topic) {
        onMessage(p.payload);
      }
    });
    socket.onopen = () => {
      heardAt = Date.now();
      const clientId = `os${[...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
      send(connectPacket({ ...broker, clientId, keepAliveSeconds: KEEP_ALIVE_SECONDS }));
    };
    socket.onmessage = (event) => {
      heardAt = Date.now();
      read(new Uint8Array(event.data));
    };
    socket.onclose = retry;
    socket.onerror = retry;
  }

  function send(bytes) {
    if (socket?.readyState !== 1) return false;
    socket.send(bytes);
    return true;
  }

  const pinger = setInterval(() => {
    if (!isOpen) return;
    if (Date.now() - heardAt > PING_MS * 2.5) retry();
    else send(pingPacket());
  }, PING_MS);

  dial();

  return {
    get isOpen() {
      return isOpen;
    },
    publish(payload) {
      return isOpen && send(publishPacket(topic, payload));
    },
    /**
     * Checks the connection now. A phone that slept often keeps a socket
     * that looks open and carries nothing.
     */
    wake() {
      if (closed) return;
      if (!isOpen) {
        tries = 0;
        dial();
        return;
      }
      const asked = Date.now();
      heardAt = 0;
      send(pingPacket());
      clearTimeout(wakeTimer);
      wakeTimer = setTimeout(() => {
        if (!closed && heardAt < asked) {
          tries = 0;
          dial();
        }
      }, answerMs);
    },
    close() {
      closed = true;
      clearTimeout(retryTimer);
      clearTimeout(wakeTimer);
      clearInterval(pinger);
      abandon();
    },
  };
}
