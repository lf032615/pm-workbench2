/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { ReactionOutline } from "@makeplane/propel/icons";
// plane imports
import { EmojiPicker } from "@plane/blocks/emoji-icon-picker";
import { cn } from "@plane/utils";
// store
import type { TPageInstance } from "@/store/pages/base-page";
// local imports
import { PageEditorHeaderLogoPicker } from "./logo-picker";

type Props = {
  page: TPageInstance;
  projectId?: string;
};

export const PageEditorHeaderRoot = observer(function PageEditorHeaderRoot(props: Props) {
  const { page } = props;
  // states
  const [isLogoPickerOpen, setIsLogoPickerOpen] = useState(false);
  // refs
  const titleRef = useRef<HTMLDivElement>(null);
  // derived values
  const { isContentEditable, logo_props, name, updatePageLogo, updateTitle } = page;
  const isLogoSelected = !!logo_props?.in_use;
  const isTitleEmpty = !name || name.trim() === "";

  // Keep the DOM in sync with the store (page switch, rename elsewhere, server
  // refresh) without re-rendering the contentEditable per keystroke - that
  // would move the caret to the end on every character.
  useEffect(() => {
    const el = titleRef.current;
    if (el && el.textContent !== (name ?? "")) el.textContent = name ?? "";
  }, [name, page.id]);

  const handleTitleInput = (event: React.FormEvent<HTMLDivElement>) => {
    if (!isContentEditable) return;
    updateTitle(event.currentTarget.textContent ?? "");
  };

  const handleTitleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // Titles are single-line: Enter drops the caret into the document body.
    if (event.key === "Enter") {
      event.preventDefault();
      document.querySelector<HTMLElement>(".ProseMirror")?.focus();
    }
  };

  return (
    <>
      <div
        className={cn("flex items-end text-left", {
          "h-[71px]": isLogoSelected,
          "h-[52px]": !isLogoSelected,
        })}
      >
        {!isLogoSelected && (
          <div
            className={cn("opacity-0 transition-all duration-200 group-hover/page-header:opacity-100", {
              "opacity-100": isTitleEmpty,
            })}
          >
            <EmojiPicker
              isOpen={isLogoPickerOpen}
              handleToggle={(val) => setIsLogoPickerOpen(val)}
              className="flex items-center justify-center"
              buttonClassName="flex items-center justify-center"
              label={
                <button
                  type="button"
                  className={cn(
                    "flex items-center gap-1 rounded-sm p-1 text-body-xs-medium text-tertiary transition-colors outline-none hover:bg-layer-1",
                    {
                      "bg-layer-1": isLogoPickerOpen,
                    }
                  )}
                >
                  <ReactionOutline className="size-4 flex-shrink-0" />
                  Icon
                </button>
              }
              onChange={updatePageLogo}
              defaultIconColor={
                logo_props?.in_use && logo_props.in_use === "icon" ? logo_props?.icon?.color : undefined
              }
              defaultOpen={logo_props?.in_use && logo_props?.in_use === "emoji" ? "emoji" : "icon"}
              disabled={!isContentEditable}
            />
          </div>
        )}
      </div>
      {/* Title editor. Upstream the collaborative editor owns the title through
          `titleRef`; this local build runs the non-collaborative
          DocumentEditor, which has no title slot, so the header renders one.
          Persistence comes from the store: `updateTitle` sets `name` and its
          reaction PATCHes the page. */}
      <div
        ref={titleRef}
        role="textbox"
        aria-label="Page title"
        tabIndex={0}
        contentEditable={isContentEditable}
        suppressContentEditableWarning
        data-placeholder="Untitled"
        spellCheck={false}
        onInput={handleTitleInput}
        onKeyDown={handleTitleKeyDown}
        className="page-title-editor w-full cursor-text whitespace-pre-wrap break-words text-[28px] font-semibold leading-[1.25] text-primary outline-none md:text-[32px] empty:before:pointer-events-none empty:before:text-placeholder empty:before:content-[attr(data-placeholder)]"
      />
      <PageEditorHeaderLogoPicker className="flex w-full flex-shrink-0" page={page} />
    </>
  );
});
