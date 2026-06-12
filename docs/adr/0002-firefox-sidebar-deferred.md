# Firefox sidebar support deferred to follow-up

Firefox lacks the Chrome `sidePanel` API; its equivalent is `sidebar_action`, which has a different behavior (opens via toolbar click or keyboard shortcut with `browser.sidebarAction.toggle()`, no `setPanelBehavior` equivalent). Rather than implement two separate sidebar APIs at once, the Firefox build ships popup-only for now: the Sidebar display mode option is hidden in Settings when `chrome.sidePanel` is unavailable.

The `sidebar_action` manifest key and `browser.sidebarAction.toggle()` wiring is the intended follow-up to bring feature parity.
