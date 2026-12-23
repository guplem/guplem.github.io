import { afterEach, describe, expect, it } from "bun:test";
import { connectBroker, connectPacket, createReader, publishPacket, subscribePacket } from "./mqtt.js";
import { fakeBrokerNet } from "./fakes.js";

const text = (bytes) => new TextDecoder().decode(bytes);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const open = [];
afterEach(() => open.splice(0).forEach((c) => c.close()));

describe("packets, against the bytes in the MQTT 3.1.1 standard", () => {
  it("writes a CONNECT with a clean session and a login", () => {
    const p = connectPacket({ clientId: "ab", username: "u", password: "p", keepAliveSeconds: 60 });
    expect([...p]).toEqual([
      0x10, 20, 0, 4, 77, 81, 84, 84, 4, 0b11000010, 0, 60, 0, 2, 97, 98, 0, 1, 117, 0, 1, 112,
    ]);
  });

  it("writes a CONNECT without a login", () => {
    expect(connectPacket({ clientId: "ab", keepAliveSeconds: 60 })[9]).toBe(0b00000010);
  });

  it("writes a SUBSCRIBE at QoS 0", () => {
    expect([...subscribePacket("a/b", 1)]).toEqual([0x82, 8, 0, 1, 0, 3, 97, 47, 98, 0]);
  });

  it("reads a PUBLISH back, also when its length needs two bytes", () => {
    const seen = [];
    const read = createReader((p) => seen.push(p));
    read(publishPacket("t", new Uint8Array(300).fill(65)));
    expect(seen).toHaveLength(1);
    expect(seen[0].type).toBe(3);
    expect(seen[0].topic).toBe("t");
    expect(text(seen[0].payload)).toBe("A".repeat(300));
  });

  it("reads packets cut and joined at any byte", () => {
    const a = publishPacket("t", new Uint8Array([1]));
    const b = publishPacket("t", new Uint8Array(200).fill(2));
    const all = new Uint8Array([...a, ...b, 0xd0, 0]);
    for (const size of [1, 3, 64, all.length]) {
      const seen = [];
      const read = createReader((p) => seen.push(p.type));
      for (let i = 0; i < all.length; i += size) read(all.subarray(i, i + size));
      expect(seen).toEqual([3, 3, 13]);
    }
  });
});

describe("a broker connection", () => {
  const connect = (net, extra = {}) => {
    const got = [];
    const c = connectBroker({
      broker: { url: "wss://one" },
      topic: "room",
      onMessage: (bytes) => got.push(text(bytes)),
      WebSocketImpl: net.WebSocket,
      retryMs: 5,
      ...extra,
    });
    open.push(c);
    return { c, got };
  };

  it("carries a message to the others on the topic", async () => {
    const net = fakeBrokerNet();
    const a = connect(net);
    const b = connect(net);
    await wait(10);
    expect(a.c.isOpen).toBe(true);
    a.c.publish(new TextEncoder().encode("hi"));
    await wait(5);
    expect(b.got).toEqual(["hi"]);
  });

  it("connects again after the socket drops, and stays shut after close()", async () => {
    const net = fakeBrokerNet();
    const { c } = connect(net);
    await wait(10);
    net.dropAll();
    expect(c.isOpen).toBe(false);
    await wait(30);
    expect(c.isOpen).toBe(true);
    c.close();
    await wait(30);
    expect(c.isOpen).toBe(false);
    expect(net.count).toBe(0);
  });

  it("replaces a socket that a sleeping phone left dead", async () => {
    const net = fakeBrokerNet();
    const { c } = connect(net, { answerMs: 10 });
    await wait(10);
    net.muteAll();
    c.wake();
    await wait(50);
    expect(c.isOpen).toBe(true);
    expect(net.opened).toBe(2);
  });
});
