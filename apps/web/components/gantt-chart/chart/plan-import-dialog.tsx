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
// hooks
import { useProjectPlan } from "@/hooks/store/use-project-plan";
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
  const { getActivePlanId } = useProjectPlan();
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
    const name = picked.name.toLowerCase();
    if (!name.endsWith(".xml") && !name.endsWith(".xlsx") && !name.endsWith(".xlsm")) {
      setToast({ type: "error", title: "只支持 MS Project XML（.xml）或计划模板 Excel（.xlsx）" });
      return;
    }
    setBusy(true);
    try {
      const result = await planService.importPlan(
        String(workspaceSlug),
        String(projectId),
        picked,
        true,
        getActivePlanId(String(projectId))
      );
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

  const handleDownloadTemplate = async () => {
    if (!workspaceSlug || !projectId) return;
    try {
      const blob = await planService.getImportTemplate(String(workspaceSlug), String(projectId));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "plan-import-template.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setToast({ type: "error", title: "模板下载失败" });
    }
  };

  const handleImport = async () => {
    if (!file || !workspaceSlug || !projectId) return;
    setBusy(true);
    try {
      const result = await planService.importPlan(
        String(workspaceSlug),
        String(projectId),
        file,
        false,
        getActivePlanId(String(projectId))
      );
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
      <div className="flex w-[600px] max-w-[calc(100vw-2rem)] flex-col gap-4 rounded-lg border border-subtle bg-surface-1 p-5 shadow-raised-200">
        <div className="flex flex-col gap-1">
          <span className="text-body-sm-medium text-primary">导入计划</span>
          <span className="min-w-0 text-caption-sm-regular break-words whitespace-normal text-tertiary">
            支持 MS Project 另存的 XML（.xml）与计划模板
            Excel（.xlsx）。层级、起止日、里程碑、自动/手动、前置关系都会带进来；导入是追加，不会清空现有行。
          </span>
          <span className="min-w-0 text-caption-sm-regular break-words whitespace-normal text-tertiary">
            Excel 列名：WBS 编号 / 名称 / 开始 / 完成 / 工期 / 前置 / 里程碑 / 计划模式 /
            责任人。前置写成「3」「3SS」「3SS+2」。
          </span>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="file"
            accept=".xml,.xlsx,.xlsm,application/xml,text/xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => void handlePick(event.target.files?.[0] ?? null)}
            className="text-body-sm-regular text-secondary file:mr-3 file:rounded-md file:border file:border-subtle file:bg-surface-2 file:px-3 file:py-1.5 file:text-body-sm-regular file:text-secondary"
          />
          <button
            type="button"
            onClick={() => void handleDownloadTemplate()}
            className="shrink-0 text-caption-sm-regular text-accent-primary hover:underline"
          >
            下载 Excel 模板
          </button>
        </div>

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
