/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { redirect } from "react-router";
import type { Route } from "./+types/profile-settings";

export const clientLoader = ({ params, request }: Route.ClientLoaderArgs) => {
  const searchParams = new URL(request.url).searchParams;
  // 这个 loader 同时服务 `profile/*`（带 splat）和裸 `settings/profile`（无 splat），
  // 后者在生成的类型里没有 `*` 字段，运行时取不到就落默认 tab。
  const splat = (params as Record<string, string | undefined>)["*"] || "";
  throw redirect(`/settings/profile/${splat || "general"}?${searchParams.toString()}`);
};

export default function ProfileSettings() {
  return null;
}
