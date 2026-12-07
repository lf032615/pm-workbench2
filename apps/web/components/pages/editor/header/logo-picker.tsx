/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { ReactionOutline } from "@makeplane/propel/icons";
// plane imports
import { EmojiPicker, Logo } from "@plane/blocks/emoji-icon-picker";
import { cn } from "@plane/utils";
// store
import type { TPageInstance } from "@/store/pages/base-page";

type Props = {
  className?: string;
  page: TPageInstance;
};

/**
 * The icon slot above the title. With no icon it shows the "Icon" affordance on
 * hover (or always for an untitled page); once selected it shows the logo and
 * stays clickable to change it. Keeping both states in one picker means the
 * icon never jumps below the title.
 */
export const PageEditorHeaderLogoPicker = observer(function PageEditorHeaderLogoPicker(props: Props) {
  const { className, page } = props;
  // states
  const [isLogoPickerOpen, setIsLogoPickerOpen] = useState(false);
  // derived values
  const { logo_props, isContentEditable, name, updatePageLogo } = page;
  const isLogoSelected = !!logo_props?.in_use;
  const isTitleEmpty = !name || name.trim() === "";

  return (
    <div
      className={cn(className, {
        "opacity-0 transition-all duration-200 group-hover/page-header:opacity-100": !isLogoSelected && !isTitleEmpty,
        "opacity-100": isLogoSelected || isTitleEmpty,
      })}
    >
      <EmojiPicker
        isOpen={isLogoPickerOpen}
        handleToggle={(val) => setIsLogoPickerOpen(val)}
        className="flex items-center justify-center"
        buttonClassName="flex items-center justify-center"
        label={
          isLogoSelected ? (
            <div
              className={cn("-ml-2 grid size-14 place-items-center rounded-sm transition-colors", {
                "hover:bg-layer-1": isContentEditable,
              })}
            >
              <Logo logo={logo_props} size={48} type="lucide" />
            </div>
          ) : (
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
          )
        }
        onChange={updatePageLogo}
        defaultIconColor={logo_props?.in_use && logo_props.in_use === "icon" ? logo_props?.icon?.color : undefined}
        defaultOpen={logo_props?.in_use && logo_props.in_use === "emoji" ? "emoji" : "icon"}
        disabled={!isContentEditable}
      />
    </div>
  );
});
