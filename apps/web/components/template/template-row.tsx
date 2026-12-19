/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { PagesOutline, ProjectsOutline, WorkItemsOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceTemplate } from "@plane/types";
// components
import { ListItem } from "@/components/core/list";
import { TemplateRowActions } from "@/components/template/template-row-actions";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";
import { usePlatformOS } from "@/hooks/use-platform-os";
// services
import { WikiService } from "@/services/wiki.service";

const wikiService = new WikiService();

type Props = {
  template: IWorkspaceTemplate;
  workspaceSlug: string;
  onEdit: () => void;
  onMutated: () => void;
  onUseProjectTemplate?: (template: IWorkspaceTemplate) => void;
};

/**
 * One template row.
 *
 * Built on the shared `ListItem` so height, hover, radius and the trailing action cluster stay
 * identical to the Wiki and project page lists; only the leading icon, the muted description and
 * the type badge are template specific.
 */
export const TemplateRow = observer(function TemplateRow(props: Props) {
  const { template, workspaceSlug, onEdit, onMutated, onUseProjectTemplate } = props;
  // refs
  const parentRef = useRef<HTMLDivElement>(null);
  // plane hooks
  const { t } = useTranslation();
  const { isMobile } = usePlatformOS();
  const router = useAppRouter();
  // states
  const [isUsing, setIsUsing] = useState(false);

  const isPageTemplate = template.template_type === "page";
  const isProjectTemplate = template.template_type === "project";

  /**
   * Page templates are used straight from the list: create the page with the template content and
   * open it. Work item templates are applied inside the work item dialog instead, because a work
   * item cannot exist without a project.
   */
  const handleUse = async () => {
    if (!isPageTemplate) return;
    setIsUsing(true);
    try {
      const page = await wikiService.createWikiPage(workspaceSlug, {
        name: template.payload?.name?.trim() || template.name,
        access: 0,
        description_html: template.payload?.description_html ?? "",
      });
      setToast({ type: "success", title: t("templates.list.toasts.page_created") });
      router.push(`/${workspaceSlug}/wiki/${page.id}`);
    } catch {
      setToast({ type: "error", title: t("templates.list.errors.action_failed") });
    } finally {
      setIsUsing(false);
    }
  };

  return (
    <ListItem
      title={template.name}
      itemLink="#"
      disableLink
      isMobile={isMobile}
      parentRef={parentRef}
      leftElementClassName="gap-2"
      prependTitleElement={
        <span className="flex items-center gap-2">
          <span className="grid size-6 shrink-0 place-items-center">
            {isPageTemplate ? (
              <PagesOutline className="size-4 text-tertiary" />
            ) : isProjectTemplate ? (
              <ProjectsOutline className="size-4 text-tertiary" />
            ) : (
              <WorkItemsOutline className="size-4 text-tertiary" />
            )}
          </span>
          <span className="shrink-0 rounded-sm border border-subtle px-1.5 py-0.5 text-caption-sm-regular text-tertiary">
            {t(`templates.list.type.${template.template_type}`)}
          </span>
        </span>
      }
      appendTitleElement={
        <>
          {template.description ? (
            <span className="max-w-md truncate text-caption-sm-regular text-tertiary">{template.description}</span>
          ) : null}
          {isProjectTemplate
            ? (() => {
                const members = template.payload?.members ?? [];
                const text = members
                  .map((member) => (member.position ? `${member.name}（${member.position}）` : member.name))
                  .join("、");
                return (
                  <span
                    className="max-w-md truncate text-caption-sm-regular text-tertiary"
                    title={text ? `模板成员：${text}` : "模板成员：未设置"}
                  >
                    {members.length > 0 ? `成员：${text}` : "成员：未设置"}
                  </span>
                );
              })()
            : null}
        </>
      }
      actionableItems={
        <>
          {(isPageTemplate || isProjectTemplate) && (
            <Button
              variant="secondary"
              size="sm"
              stretch="auto"
              label={t("templates.settings.use_template.button.default")}
              loading={isUsing}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (isProjectTemplate) onUseProjectTemplate?.(template);
                else void handleUse();
              }}
            />
          )}
          <TemplateRowActions template={template} workspaceSlug={workspaceSlug} onEdit={onEdit} onMutated={onMutated} />
        </>
      }
      actionItemContainerClassName="gap-3"
    />
  );
});
