/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * 「某人的主页」链接。
 *
 * 单人版把原版的 `/settings/profile/**` 那一整套个人设置路由删掉了（现在 settings 下面只剩工作区
 * 和项目两棵子树），所以任何还指向 `/settings/profile` 的地方都是必 404 的死链。
 * 正确目标是工作区内的主页：`/<工作区>/profile/<用户 id>`。
 *
 * 拿不到 slug 或 id 时返回 `undefined`，调用方据此退回纯文本，不要渲染一个坏链接。
 */
export const getProfileLink = (
  workspaceSlug: string | undefined | null,
  userId: string | undefined | null
): string | undefined => (workspaceSlug && userId ? `/${workspaceSlug}/profile/${userId}` : undefined);
