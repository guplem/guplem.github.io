// Page-side handle of the image engine. All pixel work runs in a module worker.

export function createEngine() {
  const worker = new Worker(new URL("./engineWorker.js", import.meta.url), { type: "module" });
  const pending = new Map();
  let next = 0;
  let broken = null;

  worker.onmessage = ({ data }) => {
    const request = pending.get(data.request);
    if (!request) return;
    pending.delete(data.request);
    if (data.error) request.reject(new Error(data.error));
    else request.resolve(data.result);
  };
  worker.onerror = (event) => {
    broken = new Error(event.message || "The image engine stopped.");
    for (const request of pending.values()) request.reject(broken);
    pending.clear();
  };

  const call = (op, args, transfer = []) =>
    new Promise((resolve, reject) => {
      if (broken) return reject(broken);
      next += 1;
      pending.set(next, { resolve, reject });
      worker.postMessage({ request: next, op, args }, transfer);
    });

  return {
    load: (id, bitmap) => call("load", { id, bitmap }, [bitmap]),
    detect: (id) => call("detect", { id }),
    suggestGlare: (id, outline) => call("suggestGlare", { id, outline }),
    render: (id, options) => call("render", { id, ...options }),
    forget: (id) => call("forget", { id }),
  };
}
