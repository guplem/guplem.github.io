// One link for the whole table: the two calls most games need.
//
//   host:   openRoom({ app, host })          -> a code to put in a link
//   guest:  joinRoom({ app, code, self })    -> joins, and rejoins by itself
//
// The guest knocks: it publishes a WebRTC offer at the room's meeting point
// (meetingPoint.js) and repeats it until the host's page publishes an
// answer. Then the two talk directly, and the guest leaves the meeting
// point. The host stays there, so the same link also serves the next guest,
// and a guest who lost the connection. Nobody has to send anything back.
//
// When the public brokers fail, a game can still pair by hand with peer.js:
// both ways end in host.connect(link).

import { newRoomCode, openMeetingPoint } from "./meetingPoint.js";
import { answerInvite, createInvite } from "./peer.js";
import { createGuest } from "./session.js";
import { keepAwake as keepScreenAwake } from "./wakeLock.js";

const TIMING = {
  knockMs: 2500, // between two copies of the same knock
  retryMs: 1500, // after a failed connection, before a new knock
  refreshMs: 60000, // an unanswered offer gets old: phones change network
  noBrokerMs: 10000, // before the page says that no broker answers
  noHostMs: 15000, // before the page says that the host does not answer
  pendingMs: 45000, // how long the host keeps an answer that nobody uses
};
const realPeers = { createInvite, answerInvite };

/** Runs `fn` when the page comes back to the front or the network returns. */
function onWake(fn) {
  const page = globalThis.document;
  const check = () => {
    if (page?.visibilityState !== "hidden") fn();
  };
  page?.addEventListener("visibilitychange", check);
  globalThis.addEventListener?.("online", check);
  return () => {
    page?.removeEventListener("visibilitychange", check);
    globalThis.removeEventListener?.("online", check);
  };
}

/**
 * Lets guests into a host's table through one code, until close().
 *
 * @param {object} options
 * @param {string} options.app - The same name the guests use.
 * @param {{ connect(link: object): void }} options.host - From createHost() in session.js.
 * @param {string} [options.code] - A code from before, so old links work after a reload.
 * @param {(isOpen: boolean) => void} [options.onStatus] - Whether guests can find the room now.
 * @returns {{ code: string, close(): void }}
 */
export function openRoom({
  app,
  host,
  code = newRoomCode(),
  onStatus = () => {},
  peers = realPeers,
  keepAwake = keepScreenAwake,
  brokers,
  WebSocketImpl,
  timing: changes,
}) {
  const timing = { ...TIMING, ...changes };
  const knocks = new Map(); // ticket -> a promise of the answer
  let meeting = null;
  let closed = false;

  const answer = async (offer) => {
    const reply = await peers.answerInvite(offer, { app });
    const giveUp = setTimeout(() => reply.cancel(), timing.pendingMs);
    reply.connected.then(
      (link) => {
        clearTimeout(giveUp);
        if (closed) link.close();
        else host.connect(link);
      },
      () => clearTimeout(giveUp),
    );
    return reply.code;
  };

  const onMessage = async (message) => {
    if (message?.t !== "knock" || typeof message.ticket !== "string") return;
    const { ticket, code: offer } = message;
    if (!knocks.has(ticket)) {
      knocks.set(ticket, answer(offer));
      if (knocks.size > 50) knocks.delete(knocks.keys().next().value);
    }
    try {
      const reply = await knocks.get(ticket);
      if (!closed) meeting?.send({ t: "answer", ticket, code: reply });
    } catch {
      /* an offer this browser cannot read; the guest will knock again with a new one */
    }
  };

  openMeetingPoint({ app, code, onMessage, onStatus, brokers, WebSocketImpl }).then(
    (opened) => {
      if (closed) opened.close();
      else meeting = opened;
    },
    () => onStatus(false),
  );
  const stopWake = onWake(() => meeting?.wake());
  const letSleep = keepAwake();

  return {
    code,
    close() {
      if (closed) return;
      closed = true;
      stopWake();
      letSleep();
      meeting?.close();
    },
  };
}

/**
 * Sits down at a table, and comes back by itself after a lost connection.
 *
 * @param {object} options
 * @param {string} options.app
 * @param {string} options.code - From the link.
 * @param {{ id: string, name: string }} options.self - Keep the id in
 *   localStorage: the host gives the same seat back to the same id. The
 *   newest page with an id wins the seat.
 * @param {(change: { state: any, version: number, peers: object[], room: string | null,
 *   status: "joining" | "live" | "quiet" | "reconnecting" | "closed",
 *   trouble: null | "no-meeting-point" | "no-host" | "blocked" }) => void} options.onChange -
 *   Called after every change. `trouble` says why a wait is long; the room
 *   keeps trying meanwhile.
 * @param {(reason: string) => void} [options.onRefuse] - The host said no. Final.
 * @param {(reason: string) => void} [options.onClose] - "removed", "host-left",
 *   "replaced" (the same player opened a newer page), "bad-code", "left". Final.
 * @param {() => string} [options.freshId]
 * @param {(id: string) => void} [options.onIdChange]
 */
export function joinRoom({
  app,
  code,
  self,
  onChange = () => {},
  onRefuse = () => {},
  onClose = () => {},
  onIdChange = () => {},
  freshId,
  peers = realPeers,
  keepAwake = keepScreenAwake,
  brokers,
  WebSocketImpl,
  timing: changes,
}) {
  const timing = { ...TIMING, ...changes };
  const me = { ...self };
  let view = { state: null, version: 0, peers: [], room: null, hostId: null, status: "joining", trouble: null };
  let guest = null;
  let meeting = null;
  let invite = null; // the offer now at the door
  let accepting = false;
  let ended = false;
  let round = 0; // a new number makes every older search stop
  let timers = [];

  const update = (part) => {
    view = { ...view, ...part };
    onChange(view);
  };
  const stopSearch = () => {
    round++;
    timers.forEach(clearInterval);
    timers = [];
    meeting?.close();
    meeting = null;
    accepting = false;
  };
  const finish = (reason, tell) => {
    if (ended) return;
    ended = true;
    stopSearch();
    invite?.cancel();
    stopWake();
    letSleep();
    view = { ...view, status: "closed", trouble: null };
    tell(reason);
    onChange(view);
  };

  const knock = () => {
    if (invite && !accepting) meeting?.send({ t: "knock", ticket: invite.ticket, code: invite.code });
  };

  async function newOffer(mine) {
    if (accepting) return;
    const old = invite;
    invite = null;
    old?.cancel();
    let made;
    try {
      made = await peers.createInvite({ app, room: "" });
    } catch {
      if (mine === round) update({ trouble: "blocked" });
      return;
    }
    if (mine !== round || invite) {
      made.cancel();
      return;
    }
    invite = made;
    knock();
  }

  async function onAnswer(message, mine) {
    if (message?.t !== "answer" || accepting || !invite || message.ticket !== invite.ticket) return;
    accepting = true;
    const used = invite;
    let link;
    try {
      link = await used.accept(message.code);
    } catch {
      used.cancel();
      if (mine !== round) return;
      accepting = false;
      invite = null;
      update({ trouble: "blocked" });
      timers.push(setTimeout(() => newOffer(mine), timing.retryMs));
      return;
    }
    if (mine !== round) {
      link.close();
      return;
    }
    invite = null;
    stopSearch();
    sitDown(link);
  }

  function sitDown(link) {
    guest = createGuest({
      app,
      self: me,
      link,
      takeOver: true,
      ...(freshId ? { freshId } : {}),
      onIdChange: (id) => {
        me.id = id;
        onIdChange(id);
      },
      onChange: ({ state, version, peers: list, room, hostId, status }) => {
        if (ended || status === "closed" || status === "joining") return;
        update({ version, room, hostId, status, trouble: null, peers: list, state: state ?? view.state });
      },
      onRefuse: (reason) => finish(reason, onRefuse),
      onClose: (reason) => {
        if (reason === "lost") {
          guest = null;
          search("reconnecting");
        } else {
          finish(reason, onClose);
        }
      },
    });
  }

  async function search(status) {
    if (ended) return;
    stopSearch();
    const mine = round;
    update({ status, trouble: null });
    let opened;
    try {
      opened = await openMeetingPoint({
        app,
        code,
        brokers,
        WebSocketImpl,
        onMessage: (message) => mine === round && onAnswer(message, mine),
        onStatus: (isOpen) => {
          if (mine === round && isOpen) knock();
        },
      });
    } catch {
      finish("bad-code", onClose);
      return;
    }
    if (mine !== round) {
      opened.close();
      return;
    }
    meeting = opened;
    const waitTooLong = () => {
      // "blocked" is what really happened; a guess must not hide it.
      if (accepting || view.trouble === "blocked") return;
      const trouble = meeting.isOpen ? "no-host" : "no-meeting-point";
      if (trouble !== view.trouble) update({ trouble });
    };
    timers.push(
      setInterval(knock, timing.knockMs),
      setInterval(() => newOffer(mine), timing.refreshMs),
      setInterval(() => meeting.isOpen || waitTooLong(), timing.noBrokerMs),
      setInterval(waitTooLong, timing.noHostMs),
    );
    newOffer(mine);
  }

  const stopWake = onWake(() => {
    if (!meeting) return;
    meeting.wake();
    knock();
  });
  const letSleep = keepAwake();
  search("joining");

  return {
    get state() {
      return view.state;
    },
    get status() {
      return view.status;
    },
    get self() {
      return { ...me };
    },
    /** Asks the host to do something. False while there is no connection. */
    dispatch(intent) {
      return guest ? guest.dispatch(intent) : false;
    },
    leave() {
      const sitting = guest;
      finish("left", onClose);
      sitting?.leave();
    },
  };
}
