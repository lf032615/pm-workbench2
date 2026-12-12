/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState, useEffect } from "react";
import { Command } from "cmdk";
import { useParams } from "next/navigation";
// plane imports
import { PagesOutline, ProjectsOutline, WorkItemsOutline } from "@makeplane/propel/icons";
import { WORKSPACE_DEFAULT_SEARCH_RESULT } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceSearchResults, TActivityEntityData } from "@plane/types";
import { cn, renderFormattedDate } from "@plane/utils";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";
import { usePowerK } from "@/hooks/store/use-power-k";
import useDebounce from "@/hooks/use-debounce";
import { WorkspaceService } from "@/services/workspace.service";
// local imports
import type { TPowerKContext, TPowerKPageType } from "../../core/types";
import { PowerKModalCommandItem } from "./command-item";
import { PowerKModalNoSearchResultsCommand } from "./no-results-command";
import { PowerKModalSearchResults } from "./search-results";
// services init
const workspaceService = new WorkspaceService();

type Props = {
  activePage: TPowerKPageType | null;
  context: TPowerKContext;
  isWorkspaceLevel: boolean;
  searchTerm: string;
  updateSearchTerm: (value: string) => void;
  handleSearchMenuClose?: () => void;
};

export function PowerKModalSearchMenu(props: Props) {
  const { activePage, context, isWorkspaceLevel, searchTerm, updateSearchTerm, handleSearchMenuClose } = props;
  // states
  const [resultsCount, setResultsCount] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState<IWorkspaceSearchResults>(WORKSPACE_DEFAULT_SEARCH_RESULT);
  const [recents, setRecents] = useState<TActivityEntityData[]>([]);
  const debouncedSearchTerm = useDebounce(searchTerm, 500);
  // navigation
  const { workspaceSlug, projectId } = useParams();
  const router = useAppRouter();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { togglePowerKModal } = usePowerK();

  // Recently visited entities fill the palette while the query is still empty; the
  // endpoint already filters by what this user may see, so nothing is re-checked here.
  useEffect(() => {
    if (activePage || !workspaceSlug) return;
    if (searchTerm.trim() !== "") return;
    workspaceService
      .fetchWorkspaceRecents(workspaceSlug.toString())
      .then((rows) => setRecents(rows ?? []))
      .catch(() => setRecents([]));
  }, [activePage, searchTerm, workspaceSlug]);

  useEffect(() => {
    if (activePage || !workspaceSlug) return;
    setIsSearching(true);

    if (debouncedSearchTerm) {
      workspaceService
        .searchWorkspace(workspaceSlug.toString(), {
          ...(projectId ? { project_id: projectId.toString() } : {}),
          search: debouncedSearchTerm,
          workspace_search: !projectId ? true : isWorkspaceLevel,
        })
        // oxlint-disable-next-line no-shadow oxlint-disable-next-line promise/always-return
        .then((results) => {
          setResults(results);
          const count = Object.keys(results.results).reduce(
            (accumulator, key) => results.results[key as keyof typeof results.results]?.length + accumulator,
            0
          );
          setResultsCount(count);
        })
        .catch(() => {
          setResults(WORKSPACE_DEFAULT_SEARCH_RESULT);
          setResultsCount(0);
        })
        .finally(() => setIsSearching(false));
    } else {
      setResults(WORKSPACE_DEFAULT_SEARCH_RESULT);
      setIsSearching(false);
    }
  }, [debouncedSearchTerm, isWorkspaceLevel, projectId, workspaceSlug, activePage]);

  if (activePage) return null;

  const handleClosePalette = () => {
    handleSearchMenuClose?.();
    togglePowerKModal(false);
  };

  const recentRows = searchTerm.trim() === "" ? recents.slice(0, 8) : [];

  const recentPath = (row: TActivityEntityData) => {
    const data = (row.entity_data ?? {}) as Record<string, unknown>;
    const entityId = (data.id as string) ?? row.entity_identifier;
    if (row.entity_name === "project") return `/${workspaceSlug}/projects/${entityId}/overview`;
    if (row.entity_name === "page") return `/${workspaceSlug}/wiki/${entityId}`;
    // work items live under /browse/<project identifier>-<sequence>; the project route only redirects there
    if (data.project_identifier && data.sequence_id) return `/${workspaceSlug}/browse/${data.project_identifier}-${data.sequence_id}`;
    const rowProjectId = (data.project_id as string) ?? (data.project as string) ?? projectId;
    return `/${workspaceSlug}/projects/${rowProjectId}/issues/${entityId}`;
  };

  const recentIcon = (row: TActivityEntityData) => {
    if (row.entity_name === "project") return <ProjectsOutline className="size-4 text-tertiary" />;
    if (row.entity_name === "page") return <PagesOutline className="size-4 text-tertiary" />;
    return <WorkItemsOutline className="size-4 text-tertiary" />;
  };

  return (
    <>
      {recentRows.length > 0 && (
        <Command.Group heading={t("power_k.group_titles.recents")} className="mt-2">
          {recentRows.map((row) => (
            <PowerKModalCommandItem
              key={row.id}
              label={(row.entity_data as { name?: string })?.name ?? row.entity_identifier}
              tooltipContent={renderFormattedDate(row.visited_at) ?? ""}
              iconNode={recentIcon(row)}
              onSelect={() => {
                handleClosePalette();
                router.push(recentPath(row));
              }}
              value={`recent-${row.id}-${row.entity_identifier}`}
            />
          ))}
        </Command.Group>
      )}

      {searchTerm.trim() !== "" && (
        <div className="mt-4 flex items-center justify-between gap-2 px-4">
          <h5
            className={cn("text-caption-sm-regular text-primary", {
              "animate-pulse": isSearching,
            })}
          >
            Search results for{" "}
            <span className="font-medium">
              {'"'}
              {searchTerm}
              {'"'}
            </span>{" "}
            in {isWorkspaceLevel ? "workspace" : "project"}:
          </h5>
        </div>
      )}

      {/* Show empty state only when not loading and no results */}
      {!isSearching && resultsCount === 0 && searchTerm.trim() !== "" && debouncedSearchTerm.trim() !== "" && (
        <PowerKModalNoSearchResultsCommand
          context={context}
          searchTerm={searchTerm}
          updateSearchTerm={updateSearchTerm}
        />
      )}

      {searchTerm.trim() !== "" && <PowerKModalSearchResults closePalette={handleClosePalette} results={results} />}
    </>
  );
}
