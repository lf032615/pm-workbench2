/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import Link from "next/link";
import { useParams } from "next/navigation";

// ui
import { useTranslation } from "@plane/i18n";
import { AddWorkItemOutline, SubscribeOutline, TickCircleOutline } from "@makeplane/propel/icons";
import type { IUserProfileData } from "@plane/types";
import { Card } from "@plane/blocks/card";
import { Loader } from "@plane/blocks/skeleton";
// types

type Props = {
  userProfile: IUserProfileData | undefined;
};

export function ProfileStats({ userProfile }: Props) {
  const { workspaceSlug, userId } = useParams();

  const { t } = useTranslation();

  // 「指派给我」那张卡删掉了（责任角色不带账号，这项恒为 0）；链接也从死路由 /settings/profile
  // 改成真正存在的主页子页，否则点一张卡就 404。
  const overviewCards = [
    {
      icon: AddWorkItemOutline,
      href: `/${workspaceSlug}/profile/${userId}/created`,
      label: t("profile.stats.created"),
      value: userProfile?.created_issues ?? "...",
    },
    {
      icon: SubscribeOutline,
      href: `/${workspaceSlug}/profile/${userId}/subscribed`,
      label: t("profile.stats.subscribed"),
      value: userProfile?.subscribed_issues ?? "...",
    },
    {
      icon: TickCircleOutline,
      href: null,
      // 这一项没有对应子页（列表按"我创建的/我订阅的"分），所以只做数字卡，不进 i18n 表。
      label: "已完成的工作项",
      value: userProfile?.completed_issues ?? "...",
    },
  ];

  return (
    <div className="@container space-y-2">
      <h3 className="text-h6-medium">{t("profile.stats.overview")}</h3>
      {userProfile ? (
        <div className="grid grid-cols-1 gap-3 @[40rem]:grid-cols-3">
          {overviewCards.map((card) => {
            const body = (
              <Card
                direction="column"
                spacing="sm"
                className="h-full min-w-0 rounded-xl border border-subtle-1 bg-layer-2 p-3"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <card.icon className="size-4 shrink-0 text-tertiary" aria-hidden />
                    <p className="truncate text-body-xs-regular text-placeholder" title={card.label}>
                      {card.label}
                    </p>
                  </div>
                  <p className="text-h5-semibold">{card.value}</p>
                </div>
              </Card>
            );

            if (!card.href) return <div key={card.label}>{body}</div>;

            return (
              <Link
                key={card.href}
                href={card.href}
                className="min-w-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
              >
                {body}
              </Link>
            );
          })}
        </div>
      ) : (
        <Loader className="grid grid-cols-1 gap-3 @[40rem]:grid-cols-3">
          <Loader.Item height="72px" />
          <Loader.Item height="72px" />
          <Loader.Item height="72px" />
        </Loader>
      )}
    </div>
  );
}
