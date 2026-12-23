import { afterEach, describe, expect, it } from "bun:test";
import { newRoomCode, openMeetingPoint } from "./meetingPoint.js";
import { fakeBrokerNet } from "./fakes.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const brokers = [{ url: "wss://one" }, { url: "wss://two" }];
const open = [];
afterEach(() => open.splice(0).forEach((m) => m.close()));

async function enter(net, code, app = "game") {
  const got = [];
  const m = await openMeetingPoint({ app, code, brokers, WebSocketImpl: net.WebSocket, onMessage: (x) => got.push(x) });
  open.push(m);
  return { m, got };
}

describe("the meeting point", () => {
  it("makes room codes that are short, safe in a link, and never the same", () => {
    const codes = new Set(Array.from({ length: 50 }, newRoomCode));
    expect(codes.size).toBe(50);
    codes.forEach((c) => expect(c).toMatch(/^[A-Za-z0-9_-]{22}$/));
  });

  it("hands a message over once, although every broker carries it", async () => {
    const net = fakeBrokerNet();
    const code = newRoomCode();
    const a = await enter(net, code);
    const b = await enter(net, code);
    await wait(10);
    await a.m.send({ t: "knock" });
    await wait(10);
    expect(net.payloads).toHaveLength(2);
    expect(b.got).toEqual([{ t: "knock" }]);
  });

  it("works while one broker is down", async () => {
    const net = fakeBrokerNet({ down: ["wss://one"] });
    const code = newRoomCode();
    const a = await enter(net, code);
    const b = await enter(net, code);
    await wait(10);
    expect(a.m.isOpen).toBe(true);
    await a.m.send({ t: "knock" });
    await wait(10);
    expect(b.got).toEqual([{ t: "knock" }]);
  });

  it("shows a stranger on the broker neither the words nor the code", async () => {
    const net = fakeBrokerNet();
    const code = newRoomCode();
    const a = await enter(net, code);
    await wait(10);
    await a.m.send({ t: "knock", secret: "hello-hello" });
    const seen = net.payloads.map((p) => new TextDecoder().decode(p)).join();
    expect(seen).not.toContain("hello-hello");
    expect(a.m.topic).not.toContain(code);
  });

  it("keeps two rooms, and two games, apart", async () => {
    const net = fakeBrokerNet();
    const code = newRoomCode();
    const a = await enter(net, code);
    const otherRoom = await enter(net, newRoomCode());
    const otherGame = await enter(net, code, "chess");
    await wait(10);
    await a.m.send({ t: "knock" });
    await wait(10);
    expect(otherRoom.got).toEqual([]);
    expect(otherGame.got).toEqual([]);
  });

  it("refuses a code that was cut short while copying", async () => {
    expect(openMeetingPoint({ app: "game", code: "abc", brokers, onMessage() {} })).rejects.toThrow("not complete");
  });
});
