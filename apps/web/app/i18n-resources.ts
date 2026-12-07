/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// Locale bundles are registered synchronously, before i18next initialises.
//
// Why: @plane/i18n loads locales through
//   import(`../locales/${language}/${namespace}.json`)
// from its prebuilt dist/index.js. Vite cannot statically analyse that
// two-variable dynamic import, so the production bundle keeps it as a runtime
// request for /locales/<lng>/<ns>.json — a path that does not exist in the
// build output. Every t() call then falls back to the raw key
// ("auth.common.email.label" instead of "Email").
//
// import.meta.glob is resolved at build time, so the bundles end up in the
// bundle itself. Only the languages this single-user build ships are inlined
// (en + zh-CN, ~600 KB raw / ~150 KB gzipped); other locales fall back to en.
//
// Importing "@plane/i18n" here starts its init(); the addResourceBundle calls
// below run right after, i.e. before the async resource load resolves, so the
// instance is populated by the time entry.client hydrates.

import { i18nInstance } from "@plane/i18n";

type TLocaleModule = { default: Record<string, unknown> };

const BUNDLES: Record<string, Record<string, TLocaleModule>> = {
  en: import.meta.glob("../../../packages/i18n/src/locales/en/*.json", { eager: true }),
  "zh-CN": import.meta.glob("../../../packages/i18n/src/locales/zh-CN/*.json", { eager: true }),
};

for (const [lng, modules] of Object.entries(BUNDLES)) {
  for (const [path, module] of Object.entries(modules)) {
    const namespace = path.split("/").pop()?.replace(/\.json$/, "");
    if (!namespace) continue;
    i18nInstance.addResourceBundle(lng, namespace, module.default, true, true);
  }
}
