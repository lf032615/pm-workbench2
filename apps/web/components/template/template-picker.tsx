/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import useSWR from "swr";
// plane imports
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { ChevronDownOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceTemplate, TWorkspaceTemplateType } from "@plane/types";
// services
import { TemplateService, WORKSPACE_TEMPLATES_SWR_KEY } from "@/services/template.service";

const templateService = new TemplateService();

type Props = {
  workspaceSlug: string;
  /** Templates are typed: a work item dialog only offers work item templates. */
  templateType: TWorkspaceTemplateType;
  onSelect: (template: IWorkspaceTemplate) => void;
  /** Trigger text before a template is picked, e.g. "Choose from template". */
  placeholder: string;
  disabled?: boolean;
};

/**
 * Template trigger for the places where a template is *applied* (work item dialog, create page
 * dialog). It is a menu, not a select: applying a template copies its content into the form once,
 * so there is no persistent "selected template" state to show afterwards.
 *
 * Reads through the same SWR key as the template library, so opening the dialog after visiting the
 * library costs no extra request, and a template created there shows up here immediately.
 */
export function TemplatePicker(props: Props) {
  const { workspaceSlug, templateType, onSelect, placeholder, disabled } = props;
  // plane hooks
  const { t } = useTranslation();

  const { data } = useSWR(
    workspaceSlug ? [WORKSPACE_TEMPLATES_SWR_KEY, workspaceSlug, templateType, false] : null,
    () => templateService.getTemplates(workspaceSlug, { type: templateType })
  );

  const templates = data ?? [];

  if (templates.length === 0)
    return (
      <span className="px-2 text-body-xs-regular text-placeholder">
        {t("templates.dropdown.no_results.work_item")}
      </span>
    );

  return (
    <Menu>
      {/* Same trigger chrome as the parent row inside the work item dialog, so the picker reads as
          one more property instead of a second button style. */}
      <MenuTrigger
        disabled={disabled}
        render={
          <button
            type="button"
            className="flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-start text-body-xs-regular text-secondary transition-colors hover:bg-layer-transparent-hover hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
          />
        }
      >
        <span className="min-w-0 flex-1 truncate">{placeholder}</span>
        <ChevronDownOutline className="size-3.5 shrink-0 text-tertiary" />
      </MenuTrigger>
      <MenuContent side="bottom" align="start">
        {templates.map((template) => (
          <MenuItem key={template.id} label={template.name} onClick={() => onSelect(template)} />
        ))}
      </MenuContent>
    </Menu>
  );
}
