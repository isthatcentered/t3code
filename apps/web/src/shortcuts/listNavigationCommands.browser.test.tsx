import { DEFAULT_RESOLVED_KEYBINDINGS } from "@t3tools/shared/keybindings";
import { createRef } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render";
import { openCommandPalette } from "../commandPaletteBus";
import { useCommandPaletteStore } from "../commandPaletteStore";
import { CommandPalette } from "../components/CommandPaletteHost";
import {
  ComposerPromptEditorTiptap as ComposerPromptEditor,
  type ComposerPromptEditorHandle,
} from "../components/ComposerPromptEditorTiptap";
import {
  Combobox,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
} from "../components/ui/combobox";
import { Menu, MenuItem, MenuPopup, MenuSearchInput, MenuTrigger } from "../components/ui/menu";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { registerListNavigationCommands } from "./listNavigationCommands";

function setup() {
  useCommandPaletteStore.setState(useCommandPaletteStore.getInitialState(), true);
}

function highlightedText(): string | null {
  return document.querySelector("[data-highlighted]")?.textContent ?? null;
}

describe("Ctrl+N / Ctrl+P list navigation", () => {
  // Linux, where Ctrl+N and Ctrl+P are also chat.new and filePicker.toggle.
  it("navigates the command palette without running outside-list shortcuts", async () => {
    setup();
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    await using screen = await render(<CommandPalette>{null}</CommandPalette>);
    const initialPath = screen.router?.state.location.href;
    using _commands = {
      [Symbol.dispose]: registerListNavigationCommands({
        keybindings: () => DEFAULT_RESOLVED_KEYBINDINGS,
      }),
    };

    openCommandPalette();
    await expect
      .element(page.getByPlaceholder("Search commands, projects, and threads..."))
      .toHaveFocus();
    await vi.waitFor(() => expect(highlightedText()).not.toBeNull());
    const first = highlightedText();

    await userEvent.keyboard("{Control>}n{/Control}");
    await vi.waitFor(() => expect(highlightedText()).not.toBe(first));
    const second = highlightedText();

    await userEvent.keyboard("{Control>}p{/Control}");
    await vi.waitFor(() => expect(highlightedText()).toBe(first));

    await userEvent.keyboard("{ArrowDown}");
    await vi.waitFor(() => expect(highlightedText()).toBe(second));
    expect(screen.router?.state.location.href).toBe(initialPath);
  });

  it("navigates an open combobox", async () => {
    setup();
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    // bare Base UI widget; no routes involved
    await using screen = await render(
      <Combobox items={["alpha", "beta", "gamma"]} open>
        <ComboboxInput aria-label="Pick project" />
        <ComboboxPopup>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxPopup>
      </Combobox>,
      { router: false },
    );
    using _commands = {
      [Symbol.dispose]: registerListNavigationCommands({
        keybindings: () => DEFAULT_RESOLVED_KEYBINDINGS,
      }),
    };

    await userEvent.click(screen.getByRole("combobox", { name: "Pick project" }));
    await userEvent.keyboard("{Control>}n{/Control}{Control>}n{/Control}");
    await vi.waitFor(() => expect(highlightedText()).toBe("beta"));

    await userEvent.keyboard("{Control>}p{/Control}");
    await vi.waitFor(() => expect(highlightedText()).toBe("alpha"));
  });

  it("navigates an open select popup and leaves a closed select trigger alone", async () => {
    setup();
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    // bare Base UI widget; no routes involved
    await using screen = await render(
      <Select defaultValue="one">
        <SelectTrigger aria-label="Choose option">
          <SelectValue />
        </SelectTrigger>
        <SelectPopup>
          <SelectItem value="one">One</SelectItem>
          <SelectItem value="two">Two</SelectItem>
          <SelectItem value="three">Three</SelectItem>
        </SelectPopup>
      </Select>,
      { router: false },
    );
    using _commands = {
      [Symbol.dispose]: registerListNavigationCommands({
        keybindings: () => DEFAULT_RESOLVED_KEYBINDINGS,
      }),
    };

    const trigger = screen.getByRole("combobox", { name: "Choose option" });
    (trigger.element() as HTMLElement).focus();
    await userEvent.keyboard("{Control>}n{/Control}");
    expect(trigger.element().getAttribute("aria-expanded")).toBe("false");

    await userEvent.click(trigger);
    await expect.element(page.getByRole("option", { name: "One" })).toHaveFocus();
    await expect
      .element(page.getByRole("option", { name: "One" }))
      .toHaveAttribute("data-highlighted", "");

    await userEvent.keyboard("{Control>}n{/Control}");
    await vi.waitFor(() => expect(highlightedText()).toBe("Two"));

    await userEvent.keyboard("{Control>}p{/Control}");
    await vi.waitFor(() => expect(highlightedText()).toBe("One"));
  });

  it("navigates an open searchable menu", async () => {
    setup();
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    // bare Base UI widget; no routes involved
    await using _screen = await render(
      <Menu defaultOpen>
        <MenuTrigger>Actions</MenuTrigger>
        <MenuPopup>
          <MenuSearchInput aria-label="Filter actions" placeholder="Filter..." />
          <MenuItem>First action</MenuItem>
          <MenuItem>Second action</MenuItem>
        </MenuPopup>
      </Menu>,
      { router: false },
    );
    using _commands = {
      [Symbol.dispose]: registerListNavigationCommands({
        keybindings: () => DEFAULT_RESOLVED_KEYBINDINGS,
      }),
    };

    await userEvent.click(page.getByRole("textbox", { name: "Filter actions" }));
    await userEvent.keyboard("{Control>}n{/Control}");
    await vi.waitFor(() => expect(highlightedText()).toBe("First action"));

    await userEvent.keyboard("{Control>}n{/Control}");
    await vi.waitFor(() => expect(highlightedText()).toBe("Second action"));

    await userEvent.keyboard("{Control>}p{/Control}");
    await vi.waitFor(() => expect(highlightedText()).toBe("First action"));
  });

  it("reaches the composer only while its suggestion menu is open", async () => {
    setup();
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    const onCommandKeyDown = vi.fn((_key: string, _event: KeyboardEvent) => false);
    const renderComposer = (suggestionsOpen: boolean) => (
      <ComposerPromptEditor
        editorRef={createRef<ComposerPromptEditorHandle>()}
        value=""
        cursor={0}
        richTextEnabled={false}
        contextRecords={new Map()}
        skills={[]}
        disabled={false}
        placeholder=""
        ariaLabel="Message"
        suggestionListId="suggestions"
        suggestionsOpen={suggestionsOpen}
        onCommandKeyDown={onCommandKeyDown}
        onChange={() => {}}
        onPaste={() => {}}
      />
    );
    // bare composer editor; no routes involved
    await using screen = await render(renderComposer(false), { router: false });
    using _commands = {
      [Symbol.dispose]: registerListNavigationCommands({
        keybindings: () => DEFAULT_RESOLVED_KEYBINDINGS,
      }),
    };
    const arrowDowns = () => onCommandKeyDown.mock.calls.filter(([key]) => key === "ArrowDown");

    await userEvent.click(screen.getByRole("textbox", { name: "Message" }));
    await userEvent.keyboard("{Control>}n{/Control}");
    expect(arrowDowns()).toHaveLength(0);

    await screen.rerender(renderComposer(true));
    await userEvent.keyboard("{Control>}n{/Control}");
    await vi.waitFor(() => expect(arrowDowns()).toHaveLength(1));
  });
});
