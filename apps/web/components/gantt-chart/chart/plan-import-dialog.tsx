/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { setToast } from "@plane/blocks/toast";
import type { IPlanImportPreview } from "@plane/types";
// services
import { ProjectPlanService } from "@/services/project/project-plan.service";

const planService = new ProjectPlanService();

type Props = {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
};

const isError = (value: unknown): value is { error: string } =>
  typeof value === "object" && value !== null && "error" in value;

/**
 * 导入 MS Project：先试算（只读文件、不落库）再确认写入。
 * .mpp 是二进制格式，浏览器端解析不了——这里明确告诉用户先在 Project 里「另存为 XML」。
 */
export const PlanImportDialog = observer(function PlanImportDialog({ open, onClose, onImported }: Props) {
  const { workspaceSlug, projectId } = useParams();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<IPlanImportPreview | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const reset = () => {
    setFile(null);
    setPreview(null);
    setBusy(false);
  };

  const handlePick = async (picked: File | null) => {
    setFile(picked);
    setPreview(null);
    if (!picked || !workspaceSlug || !projectId) return;
    if (!picked.name.toLowerCase().endsWith(".xml")) {
      setToast({ type: "error", title: "只支持 MS Project XML（.mpp 请先在 Project 里另存为 XML）" });
      return;
    }
    setBusy(true);
    try {
      const result = await planService.importMspdi(String(workspaceSlug), String(projectId), picked, true);
      if (isError(result)) {
        setToast({ type: "error", title: result.error });
        return;
      }
      setPreview(result as IPlanImportPreview);
    } catch (error) {
      setToast({ type: "error", title: isError(error) ? error.error : "读取文件失败" });
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (!file || !workspaceSlug || !projectId) return;
    setBusy(true);
    try {
      const result = await planService.importMspdi(String(workspaceSlug), String(projectId), file, false);
      if (isError(result)) {
        setToast({ type: "error", title: result.error });
        return;
      }
      const payload = result as { imported: number; links: number };
      setToast({ type: "success", title: `已导入 ${payload.imported} 行、${payload.links} 条连线` });
      reset();
      onClose();
      onImported();
    } catch (error) {
      setToast({ type: "error", title: isError(error) ? error.error : "导入失败" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-backdrop/60 p-4">
      <div className="flex w-[560px] max-w-full flex-col gap-4 rounded-lg border border-subtle bg-surface-1 p-5 shadow-raised-200">
        <div className="flex flex-col gap-1">
          <span className="text-body-sm-medium text-primary">导入 MS Project 计划</span>
          <span className="text-caption-sm-regular text-tertiary">
            支持 MS Project 另存的
            XML（MSPDI）。层级、起止日、里程碑、自动/手动、前置关系都会带进来；导入是追加，不会清空现有行。
          </span>
        </div>

        <input
          type="file"
          accept=".xml,application/xml,text/xml"
          onChange={(event) => void handlePick(event.target.files?.[0] ?? null)}
          className="text-body-sm-regular text-secondary file:mr-3 file:rounded-md file:border file:border-subtle file:bg-surface-2 file:px-3 file:py-1.5 file:text-body-sm-regular file:text-secondary"
        />

        {preview && (
          <div className="flex flex-col gap-2 rounded-md border border-subtle bg-surface-2 p-3">
            <span className="text-body-sm-medium text-primary">
              {preview.tasks} 行 · 汇总 {preview.summaries} · 里程碑 {preview.milestones} · 手动 {preview.manual} · 连线{" "}
              {preview.links}
            </span>
            <div className="flex max-h-52 flex-col gap-1 overflow-y-auto">
              {preview.preview.map((row) => (
                <div key={`${row.level}-${row.name}`} className="flex items-center gap-2 text-caption-sm-regular">
                  <span className="text-tertiary" style={{ paddingLeft: `${(row.level - 1) * 12}px` }}>
                    {row.summary ? "▸" : row.milestone ? "◆" : "•"}
                  </span>
                  <span className="truncate text-secondary">{row.name}</span>
                  <span className="ml-auto shrink-0 text-tertiary tabular-nums">
                    {row.summary ? "汇总（按子项）" : `${row.start ?? "—"} → ${row.finish ?? "—"}`}
                  </span>
                </div>
              ))}
            </div>
            {preview.tasks > preview.preview.length && (
              <span className="text-caption-sm-regular text-tertiary">
                另有 {preview.tasks - preview.preview.length} 行未在预览中展开
              </span>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            stretch="auto"
            label="取消"
            onClick={() => {
              reset();
              onClose();
            }}
          />
          <Button
            type="button"
            variant="primary"
            size="md"
            stretch="auto"
            label={busy ? "处理中…" : "确认导入"}
            disabled={!preview || busy}
            onClick={() => void handleImport()}
          />
        </div>
      </div>
    </div>
  );
});
