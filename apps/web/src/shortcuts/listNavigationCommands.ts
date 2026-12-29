import type { ResolvedKeybindingsConfig } from "@t3tools/contracts/keybindings";

import { registerCommands } from "./dispatcher";

function replayAsArrowKey(arrowKey: "ArrowDown" | "ArrowUp") {
  return (event: KeyboardEvent) => {
    if (event.key === arrowKey || !event.target) return false;
    event.preventDefault();
    event.stopPropagation();
    const KeyboardEventCtor =
      (event.view as (Window & typeof globalThis) | null)?.KeyboardEvent ?? KeyboardEvent;
    event.target.dispatchEvent(
      new KeyboardEventCtor("keydown", {
        key: arrowKey,
        code: arrowKey,
        repeat: event.repeat,
        bubbles: true,
        cancelable: true,
      }),
    );
  };
}

/**
 * Replays `list.next` / `list.previous` bindings as the arrow keys list widgets handle.
 * Captured so the original chord never reaches handlers for other commands (e.g. Ctrl+N on Linux).
 */
export function registerListNavigationCommands(options?: {
  readonly keybindings?: () => ResolvedKeybindingsConfig;
  readonly view?: Window;
}): () => void {
  return registerCommands(
    {
      "list.next": replayAsArrowKey("ArrowDown"),
      "list.previous": replayAsArrowKey("ArrowUp"),
    },
    {
      capture: true,
      ...(options?.keybindings ? { keybindings: options.keybindings } : {}),
      ...(options?.view ? { view: options.view } : {}),
      // Replayed events are untrusted; skipping them prevents swapped-arrow bindings from looping.
      when: (event) => event.isTrusted && !event.isComposing,
    },
  );
}
