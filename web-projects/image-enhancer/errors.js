// Turn a failed call into one sentence that names the fix.
//
// `openRouterClient.js` answers a failure as `{ status, message }`; status 0
// means the request never completed, and the message "cancelled" means the
// reader pressed Cancel.

/** A sentence for the reader. */
export function explainFailure({ status, message }) {
  const words = String(message ?? "").trim();
  if (status === 0 && words === "cancelled") return "Cancelled. Nothing was charged for an image you did not receive.";
  if (status === 0) return `The request did not complete: check your connection and try again. Large images can also time out. ${words}`.trim();
  if (status === 401) return "OpenRouter refused the key. Check that you pasted the whole key, or create a new one.";
  if (status === 402) return "The key has no credit left. Add credit on openrouter.ai, or raise the key's limit.";
  if (status === 403) return `OpenRouter blocked this request${words ? `: ${words}` : "."} The model may have flagged the image.`;
  if (status === 408) return "The model took too long. Try again, or pick a faster model.";
  if (status === 413) return "The image is too large for this model. Try a smaller one.";
  if (status === 429) return "Too many requests at once. Wait a moment and try again.";
  if (status === 400) return `The model did not accept the request${words ? `: ${words}` : "."}`;
  return `OpenRouter answered with an error (${status})${words ? `: ${words}` : "."} Try again, or try another model.`;
}
