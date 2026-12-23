// Stand-ins for the tests: a broker network in memory, and WebRTC pairing
// over loopback links. No page imports this file.

import { loopbackPair } from "./link.js";
import { createReader, publishPacket } from "./mqtt.js";

/** Brokers in memory, one per URL. `down` lists the URLs that refuse. */
export function fakeBrokerNet({ down = [] } = {}) {
  const sockets = new Set();
  const net = {
    down: new Set(down),
    opened: 0,
    /** Every payload published, for a test that looks at what a stranger sees. */
    payloads: [],
    get count() {
      return sockets.size;
    },
    dropAll() {
      [...sockets].forEach((s) => s.shut());
    },
    /** The sockets stay "open" but nothing passes any more. */
    muteAll() {
      sockets.forEach((s) => (s.muted = true));
    },
  };

  net.WebSocket = class {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.topics = new Set();
      this.read = createReader((packet) => this.handle(packet));
      setTimeout(() => {
        if (this.readyState !== 0) return;
        if (net.down.has(url)) return this.shut();
        net.opened++;
        this.readyState = 1;
        sockets.add(this);
        this.onopen?.();
      }, 0);
    }
    reply(bytes) {
      setTimeout(() => {
        if (this.readyState === 1 && !this.muted) this.onmessage?.({ data: new Uint8Array(bytes).buffer });
      }, 0);
    }
    handle(packet) {
      if (packet.type === 1) this.reply([0x20, 2, 0, 0]);
      if (packet.type === 12) this.reply([0xd0, 0]);
      if (packet.type === 8) {
        const length = (packet.body[2] << 8) | packet.body[3];
        this.topics.add(new TextDecoder().decode(packet.body.subarray(4, 4 + length)));
        this.reply([0x90, 3, packet.body[0], packet.body[1], 0]);
      }
      if (packet.type === 3) {
        net.payloads.push(packet.payload);
        sockets.forEach((s) => {
          if (s.url === this.url && s.topics.has(packet.topic)) s.reply(publishPacket(packet.topic, packet.payload));
        });
      }
    }
    send(bytes) {
      if (!this.muted) this.read(new Uint8Array(bytes));
    }
    shut() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      sockets.delete(this);
      this.onclose?.();
    }
    close() {
      this.shut();
    }
  };
  return net;
}

/** createInvite / answerInvite over loopback links. `blocked` makes every connection fail. */
export function fakePeers() {
  const waiting = new Map();
  let n = 0;
  const peers = {
    blocked: false,
    answers: 0,
    /** Both ends of every pair made, to cut a connection in a test. */
    pairs: [],
    async createInvite() {
      const ticket = `T${++n}`;
      const ends = loopbackPair();
      waiting.set(ticket, ends);
      return {
        ticket,
        code: `offer:${ticket}`,
        async accept() {
          if (peers.blocked) throw new Error("no route");
          peers.pairs.push(ends);
          ends.opened?.();
          return ends[0];
        },
        cancel() {},
      };
    },
    async answerInvite(code) {
      peers.answers++;
      const ticket = code.split(":")[1];
      const ends = waiting.get(ticket);
      const connected = new Promise((resolve) => (ends.opened = () => resolve(ends[1])));
      return { ticket, code: `answer:${ticket}`, connected, cancel() {} };
    },
  };
  return peers;
}
