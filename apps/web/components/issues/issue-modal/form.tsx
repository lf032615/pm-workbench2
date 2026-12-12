// oxlint-disable promise/always-return
// oxlint-disable no-shadow
// oxlint-disable jsx_a11y/prefer-tag-over-role
/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React, { useState, useRef, useEffect } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { Controller, FormProvider, useForm } from "react-hook-form";
// editor
import { ETabIndices, DEFAULT_WORK_ITEM_FORM_VALUES } from "@plane/constants";
import type { EditorRefApi } from "@plane/editor";
// i18n
import { useTranslation } from "@plane/i18n";
import { Button } from "@makeplane/propel/components/button";
import { IconButton } from "@makeplane/propel/components/icon-button";
import {
  DialogActions,
  DialogBody,
  DialogClose,
  DialogCloseGroup,
  DialogHeader,
  DialogMain,
} from "@makeplane/propel/components/dialog";
import { ArrowCollapseOutline, ArrowExpandOutline, CloseOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import type { TIssue, TWorkspaceDraftIssue, TWorkspaceTemplatePayload, IWorkspaceTemplate } from "@plane/types";
import { Switch } from "@makeplane/propel/components/switch";
import {
  convertWorkItemDataToSearchResponse,
  getUpdateFormDataForReset,
  getChangedIssuefields,
  getTabIndex,
} from "@plane/utils";
// components
import { IssueDescriptionEditor, IssueParentTag, IssueProjectSelect } from "@/components/issues/issue-modal/components";
import { IssuePropertiesPanel } from "@/components/issues/issue-modal/components/properties-panel";
// helpers
// hooks
import { useIssueModal } from "@/hooks/context/use-issue-modal";
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useProject } from "@/hooks/store/use-project";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useWorkspaceDraftIssues } from "@/hooks/store/workspace-draft";
import { usePlatformOS } from "@/hooks/use-platform-os";
import { useProjectIssueProperties } from "@/hooks/use-project-issue-properties";

export interface IssueFormProps {
  data?: Partial<TIssue>;
  issueTitleRef: React.MutableRefObject<HTMLInputElement | null>;
  isCreateMoreToggleEnabled: boolean;
  onAssetUpload: (assetId: string) => void;
  onCreateMoreToggleChange: (value: boolean) => void;
  onChange?: (formData: Partial<TIssue> | null) => void;
  onClose: () => void;
  onSubmit: (values: Partial<TIssue>, is_draft_issue?: boolean) => Promise<void>;
  projectId: string;
  isDraft: boolean;
  moveToIssue?: boolean;
  modalTitle?: string;
  primaryButtonText?: {
    default: string;
    loading: string;
  };
  isDuplicateModalOpen: boolean;
  handleDuplicateIssueModal: (isOpen: boolean) => void;
  handleDraftAndClose?: () => void;
  isProjectSelectionDisabled?: boolean;
  showActionButtons?: boolean;
  dataResetProperties?: any[];
  /** Drives the popup width: the work item dialog is viewport-sized unless the user collapses it. */
  isExpanded?: boolean;
  onToggleExpanded?: () => void;
}

export const IssueFormRoot = observer(function IssueFormRoot(props: IssueFormProps) {
  const { t } = useTranslation();
  const {
    data,
    issueTitleRef,
    onAssetUpload,
    onChange,
    onClose,
    onSubmit,
    projectId: defaultProjectId,
    isCreateMoreToggleEnabled,
    onCreateMoreToggleChange,
    isDraft,
    moveToIssue = false,
    modalTitle = `${data?.id ? t("update") : isDraft ? t("create_a_draft") : t("create_new_issue")}`,
    primaryButtonText = {
      default: `${data?.id ? t("update") : isDraft ? t("save_to_drafts") : t("save")}`,
      loading: `${data?.id ? t("updating") : t("saving")}`,
    },
    isProjectSelectionDisabled = false,
    showActionButtons = true,
    dataResetProperties = [],
    isExpanded = true,
    onToggleExpanded,
  } = props;

  // states
  const [gptAssistantModal, setGptAssistantModal] = useState(false);
  const [isMoving, setIsMoving] = useState<boolean>(false);

  // refs
  const editorRef = useRef<EditorRefApi>(null);
  const submitBtnRef = useRef<HTMLButtonElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  // router
  const { workspaceSlug, projectId: routeProjectId } = useParams();

  // store hooks
  const { getProjectById } = useProject();
  const {
    workItemTemplateId,
    isApplyingTemplate,
    selectedParentIssue,
    setWorkItemTemplateId,
    setSelectedParentIssue,
    getIssueTypeIdOnProjectChange,
    handlePropertyValuesValidation,
    handleCreateUpdatePropertyValues,
    handleTemplateChange,
  } = useIssueModal();
  const { isMobile } = usePlatformOS();
  const { moveIssue } = useWorkspaceDraftIssues();

  const {
    issue: { getIssueById },
  } = useIssueDetail();
  const { fetchCycles } = useProjectIssueProperties();
  const { getStateById } = useProjectState();

  // form info
  const methods = useForm<TIssue>({
    defaultValues: { ...DEFAULT_WORK_ITEM_FORM_VALUES, project_id: defaultProjectId, ...data },
    reValidateMode: "onChange",
  });
  const {
    formState,
    formState: { isDirty, isSubmitting, dirtyFields },
    handleSubmit,
    reset,
    watch,
    control,
    getValues,
    setValue,
  } = methods;

  const projectId = watch("project_id");

  const isDisabled = isSubmitting || isApplyingTemplate;

  const { getIndex } = getTabIndex(ETabIndices.ISSUE_FORM, isMobile);

  //reset few fields on projectId change
  useEffect(() => {
    if (isDirty) {
      if (workItemTemplateId) {
        // reset work item template id
        setWorkItemTemplateId(null);
        reset({ ...DEFAULT_WORK_ITEM_FORM_VALUES, project_id: projectId });
        editorRef.current?.clearEditor();
      } else {
        reset(getUpdateFormDataForReset(projectId, getValues()));
      }
    }
    if (projectId && routeProjectId !== projectId) fetchCycles(workspaceSlug?.toString(), projectId);

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Reset form when data prop changes
  useEffect(() => {
    if (data) {
      reset({ ...DEFAULT_WORK_ITEM_FORM_VALUES, project_id: projectId, ...data });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dataResetProperties]);

  // Update the issue type id when the project id changes
  useEffect(() => {
    const issueTypeId = watch("type_id");

    // if issue type id is present or project not available, return
    if (issueTypeId || !projectId) return;

    // get issue type id on project change
    const issueTypeIdOnProjectChange = getIssueTypeIdOnProjectChange(projectId);
    if (issueTypeIdOnProjectChange) setValue("type_id", issueTypeIdOnProjectChange, { shouldValidate: true });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, projectId]);

  useEffect(() => {
    if (workItemTemplateId && editorRef.current) {
      handleTemplateChange({
        workspaceSlug: workspaceSlug?.toString(),
        reset,
        editorRef,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workItemTemplateId]);

  const handleFormSubmit = async (formData: Partial<TIssue>, is_draft_issue = false) => {
    // Check if the editor is ready to discard
    if (!editorRef.current?.isEditorReadyToDiscard()) {
      setToast({
        type: "error",
        title: t("error"),
        message: t("editor_is_not_ready_to_discard_changes"),
      });
      return;
    }

    // check for required properties validation
    if (
      !handlePropertyValuesValidation({
        projectId: projectId,
        workspaceSlug: workspaceSlug?.toString(),
        watch: watch,
      })
    )
      return;

    const submitData = !data?.id
      ? formData
      : {
          ...getChangedIssuefields(formData, dirtyFields as { [key: string]: boolean | undefined }),
          project_id: getValues<"project_id">("project_id"),
          id: data.id,
          description_html: formData.description_html ?? "<p></p>",
          type_id: getValues<"type_id">("type_id"),
        };

    // this condition helps to move the issues from draft to project issues
    if (formData.hasOwnProperty("is_draft")) submitData.is_draft = formData.is_draft;

    await onSubmit(submitData, is_draft_issue)
      .then(() => {
        setGptAssistantModal(false);
        if (isCreateMoreToggleEnabled && workItemTemplateId) {
          handleTemplateChange({
            workspaceSlug: workspaceSlug?.toString(),
            reset,
            editorRef,
          });
        } else {
          reset({
            ...DEFAULT_WORK_ITEM_FORM_VALUES,
            ...(isCreateMoreToggleEnabled ? { ...data } : {}),
            project_id: getValues<"project_id">("project_id"),
            type_id: getValues<"type_id">("type_id"),
            description_html: data?.description_html ?? "<p></p>",
          });
          editorRef?.current?.clearEditor();
        }
      })
      .catch((error) => {
        console.error(error);
      });
  };

  const handleMoveToProjects = async () => {
    if (!data?.id || !data?.project_id || !data) return;
    setIsMoving(true);
    try {
      await handleCreateUpdatePropertyValues({
        issueId: data.id,
        issueTypeId: data.type_id,
        projectId: data.project_id,
        workspaceSlug: workspaceSlug?.toString(),
        isDraft: true,
      });

      await moveIssue(workspaceSlug.toString(), data.id, {
        ...data,
        ...getValues(),
      } as TWorkspaceDraftIssue);
    } catch {
      setToast({
        type: "error",
        title: "Error!",
        message: "Failed to move work item to project. Please try again.",
      });
    } finally {
      setIsMoving(false);
    }
  };

  const condition =
    (watch("name") && watch("name") !== "") || (watch("description_html") && watch("description_html") !== "<p></p>");

  const handleFormChange = () => {
    if (!onChange) return;

    if (isDirty && condition) onChange(watch());
    else onChange(null);
  };

  /**
   * Copies a workspace work item template into the open form. The template carries a title, a
   * description and a priority; applying it fills the form in place (the user can keep editing)
   * instead of creating the work item, so this never submits anything on its own.
   */
  const handleApplyTemplate = (template: IWorkspaceTemplate) => {
    const payload: TWorkspaceTemplatePayload = template.payload ?? {};

    if (payload.name?.trim()) setValue("name", payload.name.trim(), { shouldDirty: true, shouldValidate: true });

    if (payload.priority && payload.priority !== "none")
      setValue("priority", payload.priority as TIssue["priority"], { shouldDirty: true });

    if (payload.description_html) {
      setValue("description_html", payload.description_html, { shouldDirty: true });
      // emitUpdate keeps the form field in sync with the editor content
      editorRef.current?.setEditorValue(payload.description_html, true);
    }
  };

  // executing this useEffect when the parent_id coming from the component prop
  useEffect(() => {
    const parentId = watch("parent_id") || undefined;
    if (!parentId) return;
    if (parentId === selectedParentIssue?.id || selectedParentIssue) return;

    const issue = getIssueById(parentId);
    if (!issue) return;

    const projectDetails = getProjectById(issue.project_id);
    if (!projectDetails) return;

    const stateDetails = getStateById(issue.state_id);

    setSelectedParentIssue(
      convertWorkItemDataToSearchResponse(workspaceSlug?.toString(), issue, projectDetails, stateDetails)
    );
    // oxlint-disable-next-line eslint-plugin-react-hooks/exhaustive-deps
  }, [watch, getIssueById, getProjectById, selectedParentIssue, getStateById]);

  // executing this useEffect when isDirty changes
  useEffect(() => {
    if (!onChange) return;

    if (isDirty && condition) onChange(watch());
    else onChange(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDirty]);

  return (
    <FormProvider {...methods}>
      {/* Full-width work item composer: heading + project chip on the top start, the title and
          description in the main column, the properties card beside them, actions in the footer.
          DialogMain/DialogBody keep the description scrollable while the chip and card stay put. */}
      <form
        ref={formRef}
        onSubmit={handleSubmit((data) => handleFormSubmit(data))}
        className="flex min-h-0 w-full flex-1 flex-col"
      >
        <DialogCloseGroup>
          <div className="flex items-center gap-1">
            {onToggleExpanded && (
              <IconButton
                variant="ghost"
                size="sm"
                aria-label={isExpanded ? t("common.collapse") : t("common.expand")}
                icon={isExpanded ? <ArrowCollapseOutline /> : <ArrowExpandOutline />}
                onClick={onToggleExpanded}
              />
            )}
            <IconButton
              variant="ghost"
              size="sm"
              aria-label={t("close")}
              icon={<CloseOutline />}
              render={<DialogClose />}
            />
          </div>
        </DialogCloseGroup>
        <DialogMain>
          <DialogHeader>
            <h2 id="issue-modal-title" className="text-[20px] leading-6 font-semibold text-primary">
              {modalTitle}
            </h2>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="flex h-full min-h-0 flex-col gap-6 lg:flex-row lg:gap-[19px]">
              <div className="flex max-h-[50vh] min-h-0 min-w-0 flex-1 flex-col lg:max-h-none">
                {/* Project / parent chips sit at the top of the start column, level with the
                    properties card, exactly as the Plane create surface places them. */}
                <div className="mb-5 flex flex-wrap items-center gap-2">
                  <IssueProjectSelect
                    control={control}
                    disabled={!!data?.id || !!data?.sourceIssueId || isProjectSelectionDisabled}
                    handleFormChange={handleFormChange}
                  />
                  {watch("parent_id") && selectedParentIssue && (
                    <IssueParentTag
                      control={control}
                      selectedParentIssue={selectedParentIssue}
                      handleFormChange={handleFormChange}
                      setSelectedParentIssue={setSelectedParentIssue}
                    />
                  )}
                </div>
                <div className="shrink-0">
                  <Controller
                    control={control}
                    name="name"
                    rules={{
                      validate: (value) => (value?.trim() === "" ? t("title_is_required") : undefined),
                      required: t("title_is_required"),
                      maxLength: {
                        value: 255,
                        message: t("title_should_be_less_than_255_characters"),
                      },
                    }}
                    render={({ field: { value, onChange, ref } }) => (
                      <input
                        id="name"
                        name="name"
                        type="text"
                        value={value ?? ""}
                        onChange={(e) => {
                          onChange(e.target.value);
                          handleFormChange();
                        }}
                        ref={issueTitleRef || ref}
                        placeholder={t("title")}
                        autoFocus
                        tabIndex={getIndex("name")}
                        className="w-full bg-transparent text-[20px] leading-[25px] font-medium text-primary outline-none placeholder:text-placeholder"
                      />
                    )}
                  />
                  <span className="text-caption-sm-medium text-danger-primary">{formState.errors?.name?.message}</span>
                </div>
                <IssueDescriptionEditor
                  control={control}
                  isDraft={isDraft}
                  issueName={watch("name")}
                  issueId={data?.id}
                  descriptionHtmlData={data?.description_html}
                  editorRef={editorRef}
                  submitBtnRef={submitBtnRef}
                  gptAssistantModal={gptAssistantModal}
                  workspaceSlug={workspaceSlug?.toString()}
                  projectId={projectId}
                  handleFormChange={handleFormChange}
                  handleDescriptionHTMLDataChange={(description_html) =>
                    setValue<"description_html">("description_html", description_html)
                  }
                  setGptAssistantModal={setGptAssistantModal}
                  handleGptAssistantClose={() => reset(getValues())}
                  onAssetUpload={onAssetUpload}
                  onClose={onClose}
                  borderless
                />
              </div>
              <div className="w-full shrink-0 overflow-y-auto lg:w-[23.75rem]">
                <IssuePropertiesPanel
                  control={control}
                  id={data?.id}
                  projectId={projectId}
                  workspaceSlug={workspaceSlug?.toString()}
                  selectedParentIssue={selectedParentIssue}
                  startDate={watch("start_date")}
                  targetDate={watch("target_date")}
                  parentId={watch("parent_id")}
                  isDraft={isDraft}
                  handleFormChange={handleFormChange}
                  setSelectedParentIssue={setSelectedParentIssue}
                  onApplyTemplate={handleApplyTemplate}
                />
              </div>
            </div>
          </DialogBody>
        </DialogMain>
        {showActionButtons && (
          <DialogActions>
            {!data?.id && (
              <label
                className="me-auto inline-flex cursor-pointer items-center gap-2"
                tabIndex={getIndex("create_more")}
              >
                <Switch
                  size="sm"
                  checked={isCreateMoreToggleEnabled}
                  onCheckedChange={(checked) => onCreateMoreToggleChange(checked)}
                  aria-label={t("create_more")}
                />
                <span className="text-caption-sm-regular">{t("create_more")}</span>
              </label>
            )}
            <div tabIndex={getIndex("discard_button")}>
              <Button
                variant="secondary"
                size="lg"
                stretch="auto"
                onClick={() => {
                  if (editorRef.current?.isEditorReadyToDiscard()) {
                    onClose();
                  } else {
                    setToast({
                      type: "error",
                      title: "Error!",
                      message: "Editor is still processing changes. Please wait before proceeding.",
                    });
                  }
                }}
                label={t("Cancel")}
              />
            </div>
            <div tabIndex={isDraft ? getIndex("submit_button") : getIndex("draft_button")}>
              <Button
                variant={moveToIssue ? "secondary" : "primary"}
                size="lg"
                stretch="auto"
                type="submit"
                ref={submitBtnRef}
                loading={isSubmitting}
                disabled={isDisabled}
                label={isSubmitting ? primaryButtonText.loading : primaryButtonText.default}
              />
            </div>
            {moveToIssue && (
              <Button
                variant="primary"
                type="button"
                loading={isMoving}
                onClick={handleMoveToProjects}
                disabled={isMoving}
                size="lg"
                stretch="auto"
                label={t("add_to_project")}
              />
            )}
          </DialogActions>
        )}
      </form>
    </FormProvider>
  );
});
