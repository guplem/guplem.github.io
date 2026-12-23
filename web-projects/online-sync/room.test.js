import { afterEach, describe, expect, it } from "bun:test";
import { createHost } from "./session.js";
import { openMeetingPoint } from "./meetingPoint.js";
import { joinRoom, openRoom } from "./room.js";
import { fakeBrokerNet, fakePeers } from "./fakes.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, ms = 1500) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await wait(3);
  }
  throw new Error(`never happened: ${check}`);
}
const open = [];
afterEach(() => open.splice(0).forEach((x) => (x.leave ? x.leave() : x.close())));

function world() {
  const net = fakeBrokerNet();
  const peers = fakePeers();
  let awake = 0;
  const deps = {
    peers,
    brokers: [{ url: "wss://one" }],
    WebSocketImpl: net.WebSocket,
    keepAwake: () => {
      awake++;
      return () => awake--;
    },
    timing: { knockMs: 10, retryMs: 10, refreshMs: 400, noBrokerMs: 40, noHostMs: 40, pendingMs: 200 },
  };
  const makeHost = (state = { count: 0 }) =>
    createHost({
      app: "counter",
      room: "R",
      self: { id: "h", name: "Host" },
      state,
      apply: (s, i) => ({ count: s.count + i.n }),
    });
  const enter = (host, code) => {
    const room = openRoom({ app: "counter", host, code, ...deps });
    open.push(room);
    return room;
  };
  const join = (code, self = { id: "g", name: "Guest" }) => {
    const seen = { last: null, statuses: [], troubles: [], closed: null, refused: null };
    const guest = joinRoom({
      app: "counter",
      code,
      self,
      onChange: (c) => {
        seen.last = c;
        seen.statuses.push(c.status);
        seen.troubles.push(c.trouble);
      },
      onClose: (r) => (seen.closed = r),
      onRefuse: (r) => (seen.refused = r),
      ...deps,
    });
    open.push(guest);
    return { guest, seen };
  };
  return { net, peers, makeHost, enter, join, awake: () => awake };
}

describe("a room", () => {
  it("seats two guests from the same code, and shares one state", async () => {
    const w = world();
    const host = w.makeHost();
    const { code } = w.enter(host);
    const a = w.join(code, { id: "a", name: "A" });
    const b = w.join(code, { id: "b", name: "B" });
    await until(() => a.seen.last?.status === "live" && b.seen.last?.status === "live");
    a.guest.dispatch({ n: 2 });
    await until(() => b.seen.last.state?.count === 2);
    expect(host.state.count).toBe(2);
    expect(host.peers.map((p) => p.id).sort()).toEqual(["a", "b", "h"]);
  });

  it("lets a guest arrive before the host does", async () => {
    const w = world();
    const first = w.enter(w.makeHost());
    const { code } = first;
    first.close();
    const { seen } = w.join(code);
    await wait(30);
    w.enter(w.makeHost(), code);
    await until(() => seen.last?.status === "live");
  });

  it("reconnects by itself and keeps the last state on screen meanwhile", async () => {
    const w = world();
    const host = w.makeHost({ count: 7 });
    const { code } = w.enter(host);
    const { guest, seen } = w.join(code);
    await until(() => seen.last?.state?.count === 7);
    w.peers.pairs[0][0].close();
    await until(() => seen.last.status === "reconnecting");
    expect(seen.last.state.count).toBe(7);
    expect(guest.dispatch({ n: 1 })).toBe(false);
    await until(() => seen.last.status === "live");
    guest.dispatch({ n: 1 });
    await until(() => seen.last.state.count === 8);
    expect(seen.closed).toBeNull();
    expect(host.peers.filter((p) => p.id === "g")).toHaveLength(1);
  });

  it("does not come back after the host takes the guest out", async () => {
    const w = world();
    const host = w.makeHost();
    const { code } = w.enter(host);
    const { seen } = w.join(code);
    await until(() => seen.last?.status === "live");
    host.drop("g");
    await until(() => seen.closed === "removed");
    await wait(60);
    expect(host.peers).toHaveLength(1);
  });

  it("gives the seat to the newest page of one device, and the two do not fight", async () => {
    const w = world();
    const host = w.makeHost();
    const { code } = w.enter(host);
    const first = w.join(code);
    await until(() => first.seen.last?.status === "live");
    const second = w.join(code);
    await until(() => second.seen.last?.status === "live");
    await until(() => first.seen.closed === "replaced");
    await wait(60);
    expect(second.seen.last.status).toBe("live");
    expect(second.guest.self.id).toBe("g");
  });

  it("answers every copy of a knock, and makes one connection for all of them", async () => {
    const w = world();
    const { code } = w.enter(w.makeHost());
    const replies = [];
    const door = await openMeetingPoint({
      app: "counter",
      code,
      brokers: [{ url: "wss://one" }],
      WebSocketImpl: w.net.WebSocket,
      onMessage: (m) => replies.push(m),
    });
    open.push(door);
    await until(() => door.isOpen);
    await wait(10);
    const { ticket, code: offer } = await w.peers.createInvite();
    for (let i = 0; i < 3; i++) await door.send({ t: "knock", ticket, code: offer });
    await until(() => replies.length === 3);
    expect(w.peers.answers).toBe(1);
  });

  it("says why nothing happens: no broker, no host, or a blocked network", async () => {
    const noBroker = world();
    noBroker.net.down.add("wss://one");
    const code = "A".repeat(22);
    const a = noBroker.join(code);
    await until(() => a.seen.last?.trouble === "no-meeting-point");

    const noHost = world();
    const b = noHost.join(code);
    await until(() => b.seen.last?.trouble === "no-host");

    const blocked = world();
    blocked.peers.blocked = true;
    const { code: real } = blocked.enter(blocked.makeHost());
    const c = blocked.join(real);
    await until(() => c.seen.last?.trouble === "blocked");
    blocked.peers.blocked = false;
    await until(() => c.seen.last.status === "live");
    expect(c.seen.last.trouble).toBeNull();
  });

  it("keeps the screen awake only while the room is in use", async () => {
    const w = world();
    const room = w.enter(w.makeHost());
    const { guest, seen } = w.join(room.code);
    await until(() => seen.last?.status === "live");
    expect(w.awake()).toBe(2);
    guest.leave();
    room.close();
    room.close();
    expect(w.awake()).toBe(0);
    await until(() => w.net.count === 0);
  });

  it("lets go of the brokers once the guest is connected", async () => {
    const w = world();
    const { code } = w.enter(w.makeHost());
    const { seen } = w.join(code);
    await until(() => seen.last?.status === "live");
    await until(() => w.net.count === 1);
  });

  it("closes with a reason when the code is broken", async () => {
    const w = world();
    const { seen } = w.join("abc");
    await until(() => seen.closed === "bad-code");
  });
});
