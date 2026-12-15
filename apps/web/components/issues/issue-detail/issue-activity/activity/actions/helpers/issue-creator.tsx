/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import Link from "next/link";
import { useParams } from "next/navigation";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// lib
import { getProfileLink } from "@/lib/profile-link";

type TIssueUser = {
  activityId: string;
  customUserName?: string;
};

export function IssueCreatorDisplay(props: TIssueUser) {
  const { activityId, customUserName } = props;
  const { workspaceSlug } = useParams();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);
  const profileLink =
    activity?.actor_detail?.id != null
      ? getProfileLink(workspaceSlug?.toString(), activity.actor_detail.id)
      : undefined;

  if (!activity) return <></>;

  return (
    <>
      {customUserName || !profileLink ? (
        <span className="text-primary">{customUserName || activity.actor_detail?.display_name || "Plane"}</span>
      ) : (
        <Link href={profileLink} className="text-primary hover:underline">
          {activity.actor_detail?.display_name}
        </Link>
      )}
    </>
  );
}
