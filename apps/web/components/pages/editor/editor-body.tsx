/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useMemo, useRef } from "react";
import { observer } from "mobx-react";
// plane imports
import { DocumentEditorWithRef } from "@plane/editor";
import type { EditorRefApi, TAIMenuProps, TDisplayConfig, TFileHandler } from "@plane/editor";
import { useTranslation } from "@plane/i18n";
import type { TSearchEntityRequestPayload, TSearchResponse } from "@plane/types";
import { ERowVariant, Row } from "@plane/blocks/layout";
import { cn, generateRandomColor, hslToHex } from "@plane/utils";
// components
import { EditorMentionsRoot } from "@/components/editor/embeds/mentions";
// hooks
import { useEditorMention } from "@/hooks/editor";
import { useMember } from "@/hooks/store/use-member";
import { useWorkspace } from "@/hooks/store/use-workspace";
import { useUser } from "@/hooks/store/user";
import { usePageFilters } from "@/hooks/use-page-filters";
import { useParseEditorContent } from "@/hooks/use-parse-editor-content";
// plane web imports
import type { TExtendedEditorExtensionsConfig } from "@/hooks/pages";
import type { EPageStoreType } from "@/hooks/store";
import { useEditorFlagging } from "@/hooks/use-editor-flagging";
// store
import type { TPageInstance } from "@/store/pages/base-page";
// local imports
import { PageContentLoader } from "../loaders/page-content-loader";
import { PageEditorHeaderRoot } from "./header";
import { PageContentBrowser } from "./summary";
import { EditorAIMenu } from "./ai/menu";

export type TEditorBodyConfig = {
  fileHandler: TFileHandler;
};

export type TEditorBodyHandlers = {
  fetchEntity: (payload: TSearchEntityRequestPayload) => Promise<TSearchResponse>;
  getRedirectionLink: (pageId?: string) => string;
};

/** Debounce window for persisting page description edits. */
const SAVE_DEBOUNCE_MS = 2000;

type Props = {
  config: TEditorBodyConfig;
  editorReady: boolean;
  editorForwardRef: React.RefObject<EditorRefApi | null>;
  handleEditorReady: (status: boolean) => void;
  handleOpenNavigationPane: () => void;
  handlers: TEditorBodyHandlers;
  isNavigationPaneOpen: boolean;
  page: TPageInstance;
  projectId?: string;
  workspaceSlug: string;
  storeType: EPageStoreType;
  extendedEditorProps: TExtendedEditorExtensionsConfig;
};

export const PageEditorBody = observer(function PageEditorBody(props: Props) {
  const {
    config,
    editorForwardRef,
    handleEditorReady,
    handleOpenNavigationPane,
    handlers,
    isNavigationPaneOpen,
    page,
    storeType,
    projectId,
    workspaceSlug,
    extendedEditorProps,
  } = props;
  // refs
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestHtmlRef = useRef<string | null>(null);
  // store hooks
  const { data: currentUser } = useUser();
  const { getWorkspaceBySlug } = useWorkspace();
  const { getUserDetails } = useMember();
  // derived values
  const {
    id: pageId,
    isContentEditable,
    editor: { editorRef, updateAssetsList },
    setSyncingStatus,
    updateDescription,
  } = page;
  const workspaceId = getWorkspaceBySlug(workspaceSlug)?.id ?? "";
  // use editor mention
  const { fetchMentions } = useEditorMention({
    enableAdvancedMentions: true,
    searchEntity: handlers.fetchEntity,
  });
  // editor flaggings
  const { document: documentEditorExtensions } = useEditorFlagging({
    workspaceSlug,
    projectId,
    storeType,
  });
  // parse content
  const { getEditorMetaData } = useParseEditorContent({
    projectId,
    workspaceSlug,
  });
  // page filters
  const { fontSize, fontStyle, isFullWidth } = usePageFilters();
  // translation
  const { t } = useTranslation();
  // derived values
  const displayConfig: TDisplayConfig = useMemo(
    () => ({
      fontSize,
      fontStyle,
      wideLayout: isFullWidth,
    }),
    [fontSize, fontStyle, isFullWidth]
  );

  // ---- Non-collaborative description persistence ----
  // The document editor is initialized from `page.description_html` and edits are
  // persisted through a debounced PATCH (`updateDescription`). The pending save is
  // flushed on unmount / page switch so no edit is silently dropped; failures are
  // retried once and otherwise surfaced through the page syncing status.
  const flushSave = useCallback(async () => {
    const html = latestHtmlRef.current;
    if (html == null) return;
    latestHtmlRef.current = null;
    setSyncingStatus("syncing");
    try {
      await updateDescription({
        description_binary: "",
        description_html: html,
        description_json: {},
      });
      setSyncingStatus("synced");
    } catch (_error) {
      // retry once
      try {
        await updateDescription({
          description_binary: "",
          description_html: html,
          description_json: {},
        });
        setSyncingStatus("synced");
      } catch (__error) {
        setSyncingStatus("error");
      }
    }
  }, [setSyncingStatus, updateDescription]);

  const handleDescriptionChange = useCallback(
    (_json: object, html: string) => {
      latestHtmlRef.current = html;
      setSyncingStatus("syncing");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void flushSave();
      }, SAVE_DEBOUNCE_MS);
    },
    [flushSave, setSyncingStatus]
  );

  // Flush pending save when page switches or component unmounts
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      void flushSave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  // Last-chance flush when the tab is closed / reloaded with an unsaved edit.
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (latestHtmlRef.current != null) void flushSave();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [flushSave]);

  const getAIMenu = useCallback(
    ({ isOpen, onClose }: TAIMenuProps) => (
      <EditorAIMenu
        editorRef={editorRef}
        isOpen={isOpen}
        onClose={onClose}
        workspaceId={workspaceId}
        workspaceSlug={workspaceSlug}
      />
    ),
    [editorRef, workspaceId, workspaceSlug]
  );

  const userConfig = useMemo(
    () => ({
      id: currentUser?.id ?? "",
      name: currentUser?.display_name ?? "",
      color: hslToHex(generateRandomColor(currentUser?.id ?? "")),
    }),
    [currentUser?.display_name, currentUser?.id]
  );

  const blockWidthClassName = cn(
    "mx-auto block w-full max-w-[720px] bg-transparent transition-all duration-200 ease-in-out",
    {
      "max-w-[1152px]": isFullWidth,
    }
  );

  // Wait for the detail payload before mounting the editor. The list endpoint
  // omits `description_html`, so mounting on list data alone gives the editor an
  // empty document; its debounce then PATCHes that empty HTML back and wipes
  // whatever was stored. (`pageId` alone is not enough — it exists as soon as
  // the route resolves.)
  const isPageLoading = pageId === undefined || page.description_html === undefined;

  if (isPageLoading) return <PageContentLoader className={blockWidthClassName} />;

  return (
    <Row
      className="vertical-scrollbar relative scrollbar-md flex size-full flex-col overflow-x-hidden overflow-y-auto duration-200"
      variant={ERowVariant.HUGGING}
    >
      <div id="page-content-container" className="relative w-full flex-shrink-0">
        {/* table of content */}
        {!isNavigationPaneOpen && (
          <div className="page-summary-container pointer-events-none absolute top-[64px] right-0 z-[5] h-full">
            <div className="pointer-events-auto sticky top-[72px]">
              <div className="group/page-toc relative px-page-x">
                {/* oxlint-disable-next-line jsx_a11y/click-events-have-key-events */}
                <div
                  className="max-h-[50vh] !cursor-pointer overflow-hidden"
                  // oxlint-disable-next-line jsx_a11y/prefer-tag-over-role
                  role="button"
                  aria-label={t("page_navigation_pane.outline_floating_button")}
                  onClick={handleOpenNavigationPane}
                >
                  <PageContentBrowser className="overflow-y-auto" editorRef={editorRef} showOutline />
                </div>
                <div className="vertical-scrollbar pointer-events-none absolute top-0 right-0 scrollbar-sm max-h-[70vh] w-52 translate-x-1/2 overflow-y-scroll rounded-sm bg-surface-2 p-4 whitespace-nowrap opacity-0 transition-all duration-300 group-hover/page-toc:pointer-events-auto group-hover/page-toc:-translate-x-1/4 group-hover/page-toc:opacity-100">
                  <PageContentBrowser className="overflow-y-auto" editorRef={editorRef} />
                </div>
              </div>
            </div>
          </div>
        )}
        <div>
          <div className="page-header-container group/page-header mb-10">
            <div className={blockWidthClassName}>
              <PageEditorHeaderRoot page={page} projectId={projectId} />
            </div>
          </div>
          {/* pageId as key: re-mount the editor when switching pages so it
              re-initializes from the new page's description_html */}
          <DocumentEditorWithRef
            key={pageId}
            editable={isContentEditable}
            id={pageId}
            fileHandler={config.fileHandler}
            handleEditorReady={handleEditorReady}
            ref={editorForwardRef}
            containerClassName="h-full p-0 pb-64 border-0 sm:rounded-none"
            displayConfig={displayConfig}
            getEditorMetaData={getEditorMetaData}
            value={page.description_html ?? "<p></p>"}
            onChange={handleDescriptionChange}
            mentionHandler={{
              searchCallback: async (query) => {
                const res = await fetchMentions(query);
                if (!res) throw new Error("Failed in fetching mentions");
                return res;
              },
              // oxlint-disable-next-line no-shadow
              renderComponent: (props) => <EditorMentionsRoot {...props} />,
              getMentionedEntityDetails: (id: string) => ({ display_name: getUserDetails(id)?.display_name ?? "" }),
            }}
            user={userConfig}
            disabledExtensions={documentEditorExtensions.disabled}
            flaggedExtensions={documentEditorExtensions.flagged}
            aiHandler={{
              menu: getAIMenu,
            }}
            onAssetChange={updateAssetsList}
            extendedEditorProps={extendedEditorProps}
          />
        </div>
      </div>
    </Row>
  );
});
