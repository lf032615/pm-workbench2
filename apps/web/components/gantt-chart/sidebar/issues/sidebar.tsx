/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { RefObject } from "react";
import { useState } from "react";
import { observer } from "mobx-react";
// ui
import { ChevronDownOutline, ChevronRightOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import { GANTT_TIMELINE_TYPE } from "@plane/types";
import type { IBlockUpdateData } from "@plane/types";
import { Loader } from "@plane/blocks/skeleton";
import { cn } from "@plane/utils";
// components
import RenderIfVisible from "@/components/core/render-if-visible-HOC";
import { useIssueHierarchy } from "@/components/issues/issue-layouts/gantt/hierarchy-context";
import { GanttLayoutListItemLoader } from "@/components/ui/loader/layouts/gantt-layout-loader";
//hooks
import { useIntersectionObserver } from "@/hooks/use-intersection-observer";
import { useIssuesStore } from "@/hooks/use-issue-layout-store";
import type { TSelectionHelper } from "@/hooks/use-multiple-select";
// local imports
import { useTimeLineChart } from "@/hooks/use-timeline-chart";
import { GanttDnDHOC } from "../gantt-dnd-HOC";
import { handleOrderChange } from "../utils";
import { IssuesSidebarBlock } from "./block";

type Props = {
  blockUpdateHandler: (block: any, payload: IBlockUpdateData) => void;
  canLoadMoreBlocks?: boolean;
  loadMoreBlocks?: () => void;
  ganttContainerRef: RefObject<HTMLDivElement | null>;
  blockIds: string[];
  enableReorder: boolean;
  enableSelection: boolean;
  showAllBlocks?: boolean;
  selectionHelpers?: TSelectionHelper;
  isEpic?: boolean;
  showPredecessorColumn?: boolean;
};

export const IssueGanttSidebar = observer(function IssueGanttSidebar(props: Props) {
  const {
    blockUpdateHandler,
    blockIds,
    enableReorder,
    enableSelection,
    loadMoreBlocks,
    canLoadMoreBlocks,
    ganttContainerRef,
    showAllBlocks = false,
    selectionHelpers,
    isEpic = false,
    showPredecessorColumn = false,
  } = props;

  const { getBlockById } = useTimeLineChart(GANTT_TIMELINE_TYPE.ISSUE);
  const { t } = useTranslation();
  const { showSubIssues, childIdsByParent, expandedParentIds, toggleExpandParent } = useIssueHierarchy();

  const {
    issues: { getIssueLoader },
  } = useIssuesStore();

  const [intersectionElement, setIntersectionElement] = useState<HTMLDivElement | null>(null);

  const isPaginating = !!getIssueLoader();

  useIntersectionObserver(
    ganttContainerRef,
    isPaginating ? null : intersectionElement,
    loadMoreBlocks,
    "100% 0% 100% 0%"
  );

  const handleOnDrop = (
    draggingBlockId: string | undefined,
    droppedBlockId: string | undefined,
    dropAtEndOfList: boolean
  ) => {
    handleOrderChange(draggingBlockId, droppedBlockId, dropAtEndOfList, blockIds, getBlockById, blockUpdateHandler);
  };

  return (
    <div>
      {blockIds ? (
        <>
          {blockIds.map((blockId, index) => {
            const block = getBlockById(blockId);
            const isBlockVisibleOnSidebar = block?.start_date && block?.target_date;

            // hide the block if it doesn't have start and target dates and showAllBlocks is false
            if (!block || (!showAllBlocks && !isBlockVisibleOnSidebar)) return;

            const childIds = childIdsByParent[block.id] ?? [];
            const isExpanded = showSubIssues || expandedParentIds.includes(block.id);
            const isChildIssue = !!block.data?.parent_id;

            return (
              <RenderIfVisible
                key={block.id}
                root={ganttContainerRef}
                horizontalOffset={100}
                verticalOffset={200}
                shouldRecordHeights={false}
                placeholderChildren={<GanttLayoutListItemLoader />}
              >
                <div className="flex items-stretch">
                  <div className="flex w-4 shrink-0 items-center justify-center">
                    {childIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleExpandParent(block.id)}
                        className="flex size-4 items-center justify-center rounded-xs text-tertiary transition-colors hover:bg-layer-transparent-hover hover:text-primary"
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? t("common.collapse") : t("common.expand")}
                      >
                        {isExpanded ? (
                          <ChevronDownOutline className="size-2.5" />
                        ) : (
                          <ChevronRightOutline className="size-2.5" />
                        )}
                      </button>
                    )}
                  </div>
                  <div className={cn("min-w-0 flex-grow", { "pl-3": isChildIssue })}>
                    <GanttDnDHOC
                      id={block.id}
                      isLastChild={index === blockIds.length - 1}
                      isDragEnabled={enableReorder}
                      onDrop={handleOnDrop}
                    >
                      {(isDragging: boolean) => (
                        <IssuesSidebarBlock
                          block={block}
                          enableSelection={enableSelection}
                          isDragging={isDragging}
                          selectionHelpers={selectionHelpers}
                          isEpic={isEpic}
                          showPredecessorColumn={showPredecessorColumn}
                        />
                      )}
                    </GanttDnDHOC>
                  </div>
                </div>
              </RenderIfVisible>
            );
          })}
          {canLoadMoreBlocks && (
            <div ref={setIntersectionElement} className="p-2">
              <div className="flex h-10 w-full animate-pulse items-center justify-between gap-1.5 rounded-sm bg-layer-1 px-4 py-1.5 md:h-8 md:px-1" />
            </div>
          )}
        </>
      ) : (
        <Loader className="space-y-3 pr-2">
          <Loader.Item height="34px" />
          <Loader.Item height="34px" />
          <Loader.Item height="34px" />
          <Loader.Item height="34px" />
        </Loader>
      )}
    </div>
  );
});
