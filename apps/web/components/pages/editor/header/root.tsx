/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useRef } from "react";
import { observer } from "mobx-react";
// plane imports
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
  // refs
  const titleRef = useRef<HTMLDivElement>(null);
  // derived values
  const { isContentEditable, logo_props, name, updateTitle } = page;
  const isLogoSelected = !!logo_props?.in_use;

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
        <PageEditorHeaderLogoPicker className="flex w-full flex-shrink-0" page={page} />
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
        className="page-title-editor w-full cursor-text text-[28px] leading-[1.25] font-semibold break-words whitespace-pre-wrap text-primary outline-none empty:before:pointer-events-none empty:before:text-placeholder empty:before:content-[attr(data-placeholder)] md:text-[32px]"
      />
    </>
  );
});
