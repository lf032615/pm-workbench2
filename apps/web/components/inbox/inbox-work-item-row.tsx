/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import type { ElementType } from "react";
import { observer } from "mobx-react";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import {
  ClockOutline,
  CloseCircleFilled,
  DuplicateOfFilled,
  TickCircleFilled,
  TriageOutline,
} from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { EInboxIssueStatus } from "@plane/types";
import { renderFormattedDate } from "@plane/utils";
// components
import { ListItem } from "@/components/core/list";
// hooks
import { useInboxIssues } from "@/hooks/store/use-inbox-issues";
import { useProject } from "@/hooks/store/use-project";
import { useProjectInbox } from "@/hooks/store/use-project-inbox";
import { useUserPermissions } from "@/hooks/store/user";
import { usePlatformOS } from "@/hooks/use-platform-os";

type TStatusMeta = {
  icon: ElementType;
  className: string;
  labelKey: string;
};

const STATUS_META: Record<number, TStatusMeta> = {
  [EInboxIssueStatus.PENDING]: {
    icon: TriageOutline,
    className: "text-tertiary",
    labelKey: "inbox_issue.status.pending.title",
  },
  [EInboxIssueStatus.SNOOZED]: {
    icon: ClockOutline,
    className: "text-tertiary",
    labelKey: "inbox_issue.status.snoozed.title",
  },
  [EInboxIssueStatus.ACCEPTED]: {
    icon: TickCircleFilled,
    className: "text-success-primary",
    labelKey: "inbox_issue.status.accepted.title",
  },
  [EInboxIssueStatus.DECLINED]: {
    icon: CloseCircleFilled,
    className: "text-danger-primary",
    labelKey: "inbox_issue.status.declined.title",
  },
  [EInboxIssueStatus.DUPLICATE]: {
    icon: DuplicateOfFilled,
    className: "text-tertiary",
    labelKey: "inbox_issue.status.duplicate.title",
  },
};

type Props = {
  issueId: string;
  workspaceSlug: string;
  projectId: string;
  /** Identifier prefix of the owning project, e.g. `M071`. */
  projectIdentifier?: string;
};

/**
 * One Intake work item row.
 *
 * Rows reuse the shared `ListItem` chrome so height, hover and link behaviour stay
 * identical to the rest of the list pages; the triage status lives on the inbox
 * issue store, so accepting or declining re-renders the row in place.
 */
export const InboxWorkItemRow = observer(function InboxWorkItemRow(props: Props) {
  const { issueId, workspaceSlug, projectId, projectIdentifier } = props;
  // refs
  const parentRef = useRef<HTMLDivElement>(null);
  // plane hooks
  const { t } = useTranslation();
  const { isMobile } = usePlatformOS();
  // store hooks
  const inboxIssue = useInboxIssues(issueId);
  const projectInbox = useProjectInbox();
  const { getProjectById } = useProject();
  const { allowPermissions } = useUserPermissions();
  // states
  const [pendingAction, setPendingAction] = useState<EInboxIssueStatus | null>(null);

  if (!inboxIssue?.issue?.id) return null;

  const issue = inboxIssue.issue;
  const status = inboxIssue.status;
  const meta = STATUS_META[status] ?? STATUS_META[EInboxIssueStatus.PENDING];
  const identifier = `${projectIdentifier ?? getProjectById(projectId)?.identifier ?? ""}-${issue.sequence_id}`;
  const canTriage = allowPermissions(
    [EUserPermissions.ADMIN],
    EUserPermissionsLevel.PROJECT,
    workspaceSlug,
    projectId
  );

  const handleTriage = async (nextStatus: EInboxIssueStatus) => {
    setPendingAction(nextStatus);
    try {
      await inboxIssue.updateInboxIssueStatus(nextStatus);
      setToast({
        type: "success",
        title:
          nextStatus === EInboxIssueStatus.ACCEPTED
            ? t("inbox_issue.actions.accept")
            : t("inbox_issue.actions.decline"),
      });
      await projectInbox.fetchInboxIssues(workspaceSlug, projectId, "mutation-loading");
    } catch {
      setToast({ type: "error", title: t("inbox_issue.errors.accept_permission") });
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <ListItem
      title={issue.name ?? ""}
      itemLink={`/${workspaceSlug}/projects/${projectId}/issues/${issue.id}`}
      isMobile={isMobile}
      parentRef={parentRef}
      leftElementClassName="gap-3"
      prependTitleElement={
        <span className="flex items-center gap-3">
          <span className="grid size-4 shrink-0 place-items-center">
            <meta.icon className={`size-4 ${meta.className}`} />
          </span>
          <span className="w-20 shrink-0 text-caption-sm-regular text-tertiary">{identifier}</span>
        </span>
      }
      appendTitleElement={
        <span className="flex items-center gap-3 text-caption-sm-regular text-tertiary">
          <span className={meta.className}>{t(meta.labelKey)}</span>
          {issue.created_at && <span>{renderFormattedDate(issue.created_at)}</span>}
        </span>
      }
      actionableItems={
        status === EInboxIssueStatus.PENDING && canTriage ? (
          <>
            <Button
              variant="secondary"
              size="sm"
              stretch="auto"
              label={t("inbox_issue.actions.decline")}
              loading={pendingAction === EInboxIssueStatus.DECLINED}
              disabled={!!pendingAction}
              onClick={() => void handleTriage(EInboxIssueStatus.DECLINED)}
            />
            <Button
              variant="primary"
              size="sm"
              stretch="auto"
              label={t("inbox_issue.actions.accept")}
              loading={pendingAction === EInboxIssueStatus.ACCEPTED}
              disabled={!!pendingAction}
              onClick={() => void handleTriage(EInboxIssueStatus.ACCEPTED)}
            />
          </>
        ) : undefined
      }
      actionItemContainerClassName="gap-2"
    />
  );
});
