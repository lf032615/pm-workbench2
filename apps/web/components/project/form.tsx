/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { InfoOutline } from "@makeplane/propel/icons";
import { FieldLabel } from "@makeplane/propel/elements/field";
import { InputField } from "@makeplane/propel/components/input-field";
import { TextAreaField } from "@makeplane/propel/components/text-area-field";
import { useTranslation } from "@plane/i18n";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { EmojiPicker, Logo } from "@plane/blocks/emoji-icon-picker";
import { setToast } from "@plane/blocks/toast";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { EFileAssetType } from "@plane/types";
import type { IProject, IWorkspace, TProjectStatus } from "@plane/types";
import {
  Select as PropelSelect,
  SelectContent,
  SelectItem,
  SelectList,
  SelectTrigger,
} from "@makeplane/propel/components/select";
import useSWR, { mutate as globalMutate } from "swr";
import { renderFormattedDate } from "@plane/utils";
import { CoverImage } from "@/components/common/cover-image";
import { ImagePickerPopover } from "@/components/core/image-picker-popover";
// helpers
import { handleCoverImageChange } from "@/helpers/cover-image.helper";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { usePlatformOS } from "@/hooks/use-platform-os";
// local components
import { PROJECT_STATUS_OPTIONS } from "./project-status";
// services
import { ProjectService } from "@/services/project";
// local imports
import { CustomerService } from "@/services/customer.service";

export interface IProjectDetailsForm {
  project: IProject;
  workspaceSlug: string;
  projectId: string;
  isAdmin: boolean;
  embedded?: boolean;
  onSaved?: () => void;
}
const projectService = new ProjectService();
const customerService = new CustomerService();

export function ProjectDetailsForm(props: IProjectDetailsForm) {
  const { project, workspaceSlug, projectId, isAdmin, embedded = false, onSaved } = props;
  const { t } = useTranslation();
  // states
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  // store hooks
  const { updateProject } = useProject();
  const { isMobile } = usePlatformOS();
  // The customer list is tiny and only needed for this one field; the shared customer
  // page fetches it under the same SWR key, so opening settings reuses the cached copy.
  const { data: customers } = useSWR(workspaceSlug ? `CUSTOMERS_${workspaceSlug}` : null, () =>
    customerService.getCustomers(workspaceSlug)
  );

  // form info
  const {
    handleSubmit,
    watch,
    control,
    setValue,
    setError,
    reset,
    formState: { errors, isDirty },
    getValues,
  } = useForm<IProject>({
    defaultValues: {
      ...project,
      workspace: (project.workspace as IWorkspace).id,
    },
  });
  // derived values
  const coverImage = watch("cover_image_url");
  const customerOptions = [
    { label: t("customer.no_customer"), value: "" },
    ...(customers ?? []).map((customer) => ({ label: customer.name, value: customer.id })),
  ];

  useEffect(() => {
    if (project && projectId !== getValues("id")) {
      reset({
        ...project,
        workspace: (project.workspace as IWorkspace).id,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, projectId]);

  // handlers
  const handleIdentifierChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    const alphanumericValue = value.replace(/[^a-zA-Z0-9]/g, "");
    const formattedValue = alphanumericValue.toUpperCase();
    setValue("identifier", formattedValue);
  };

  const handleUpdateChange = async (payload: Partial<IProject>) => {
    if (!workspaceSlug || !project) return;
    return updateProject(workspaceSlug.toString(), project.id, payload)
      .then(() => {
        reset({ ...getValues(), ...payload });
        // 项目归属变化会影响客户列表的项目计数与客户详情聚合，跨页失效这两类缓存
        void globalMutate(
          (key) =>
            typeof key === "string" &&
            (key.startsWith(`CUSTOMERS_${workspaceSlug}`) || key.startsWith(`CUSTOMER_OVERVIEW_${workspaceSlug}`))
        );
        setToast({
          type: "success",
          title: t("toast.success"),
          message: t("project_settings.general.toast.success"),
        });
        onSaved?.();
      })
      .catch((err) => {
        try {
          // Handle the new error format where codes are nested in arrays under field names
          const errorData = err ?? {};

          const nameError = errorData.name?.includes("PROJECT_NAME_ALREADY_EXIST");
          const identifierError = errorData?.identifier?.includes("PROJECT_IDENTIFIER_ALREADY_EXIST");
          const nameSpecialCharError = errorData?.name?.includes("PROJECT_NAME_CANNOT_CONTAIN_SPECIAL_CHARACTERS");

          if (nameError || identifierError || nameSpecialCharError) {
            if (nameError) {
              setToast({
                type: "error",
                title: t("toast.error"),
                message: t("project_name_already_taken"),
              });
            }

            if (identifierError) {
              setToast({
                type: "error",
                title: t("toast.error"),
                message: t("project_identifier_already_taken"),
              });
            }

            if (nameSpecialCharError) {
              setToast({
                type: "error",
                title: t("toast.error"),
                message: t("project_name_cannot_contain_special_characters"),
              });
            }
          } else {
            setToast({
              type: "error",
              title: t("toast.error"),
              message: t("something_went_wrong"),
            });
          }
        } catch (error) {
          // Fallback error handling if the error processing fails
          console.error("Error processing API error:", error);
          setToast({
            type: "error",
            title: t("toast.error"),
            message: t("something_went_wrong"),
          });
        }
      });
  };

  const onSubmit = async (formData: IProject) => {
    if (!workspaceSlug) return;
    setIsLoading(true);
    const payload: Partial<IProject> = {
      name: formData.name,
      identifier: formData.identifier,
      description: formData.description,
      status: formData.status ?? "in_progress",

      logo_props: formData.logo_props,
      customer: formData.customer ?? null,
    };

    // Handle cover image changes
    try {
      const coverImagePayload = await handleCoverImageChange(project.cover_image_url, formData.cover_image_url, {
        workspaceSlug: workspaceSlug.toString(),
        entityIdentifier: project.id,
        entityType: EFileAssetType.PROJECT_COVER,
        isUserAsset: false,
      });

      if (coverImagePayload) {
        Object.assign(payload, coverImagePayload);
      }
    } catch (error) {
      console.error("Error handling cover image:", error);
      setToast({
        type: "error",
        title: t("toast.error"),
        message: error instanceof Error ? error.message : "封面图处理失败",
      });
      setIsLoading(false);
      return;
    }

    if (project.identifier !== formData.identifier)
      await projectService
        .checkProjectIdentifierAvailability(workspaceSlug, payload.identifier ?? "")
        .then(async (res) => {
          if (res.exists) setError("identifier", { message: t("common.identifier_already_exists") });
          else await handleUpdateChange(payload);
        });
    else await handleUpdateChange(payload);
    setTimeout(() => {
      setIsLoading(false);
    }, 300);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      {!embedded && (
        <div className="relative h-44 w-full">
          <div className="absolute inset-0 rounded-md bg-gradient-to-t from-black/80 via-black/50 to-transparent" />
          <CoverImage src={coverImage} alt="项目封面图片" className="h-44 w-full rounded-md" />
          <div className="absolute bottom-4 z-5 flex w-full items-end justify-between gap-3 px-4">
            <div className="flex flex-grow gap-3 truncate">
              <Controller
                control={control}
                name="logo_props"
                render={({ field: { value, onChange } }) => (
                  <EmojiPicker
                    iconType="material"
                    closeOnSelect={false}
                    isOpen={isOpen}
                    handleToggle={(val: boolean) => setIsOpen(val)}
                    className="flex items-center justify-center"
                    buttonClassName="flex size-[52px] shrink-0 items-center justify-center rounded-lg bg-layer-3/50"
                    label={<Logo logo={value} size={28} />}
                    // TODO: fix types
                    onChange={(val: any) => {
                      let logoValue = {};

                      if (val?.type === "emoji")
                        logoValue = {
                          value: val.value,
                        };
                      else if (val?.type === "icon") logoValue = val.value;

                      onChange({
                        in_use: val?.type,
                        [val?.type]: logoValue,
                      });
                      setIsOpen(false);
                    }}
                    defaultIconColor={value?.in_use && value.in_use === "icon" ? value?.icon?.color : undefined}
                    defaultOpen={value.in_use && value.in_use === "emoji" ? "emoji" : "icon"}
                    disabled={!isAdmin}
                  />
                )}
              />
              <div className="flex flex-col gap-1 truncate text-on-color">
                <span className="truncate text-body-md-semibold">{watch("name")}</span>
                <span className="flex items-center gap-2 text-body-xs-regular">
                  <span>{watch("identifier")}</span>
                </span>
              </div>
            </div>
            <div className="flex flex-shrink-0 justify-center">
              <div>
                <Controller
                  control={control}
                  name="cover_image_url"
                  render={({ field: { value, onChange } }) => (
                    <ImagePickerPopover
                      label={t("change_cover")}
                      control={control}
                      onChange={onChange}
                      value={value ?? null}
                      disabled={!isAdmin}
                      projectId={project.id}
                    />
                  )}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      <div className={embedded ? "flex flex-col gap-4" : "mt-8 flex flex-col gap-8"}>
        <Controller
          control={control}
          name="name"
          rules={{
            required: t("name_is_required"),
            maxLength: {
              value: 255,
              message: "项目名称不能超过 255 个字符",
            },
          }}
          render={({ field: { value, onChange, ref } }) => (
            <InputField
              size={embedded ? "md" : "lg"}
              orientation="vertical"
              id="name"
              name="name"
              type="text"
              label={t("common.project_name")}
              ref={ref}
              value={value}
              onChange={onChange}
              error={errors?.name?.message}
              placeholder={t("common.project_name")}
              disabled={!isAdmin}
            />
          )}
        />
        <Controller
          name="description"
          control={control}
          render={({ field: { value, onChange } }) => (
            <TextAreaField
              size="lg"
              resize="none"
              autoResize
              maxRows={embedded ? 4 : 8}
              id="description"
              name="description"
              label={t("description")}
              value={value}
              placeholder={t("project_description_placeholder")}
              onChange={onChange}
              error={errors?.description?.message}
              disabled={!isAdmin}
            />
          )}
        />
        <div className={embedded ? "grid grid-cols-1 gap-4 md:grid-cols-3" : "grid grid-cols-1 gap-6 md:grid-cols-3"}>
          <div>
            <Controller
              control={control}
              name="identifier"
              rules={{
                required: t("project_id_is_required"),
                validate: (value) => /^[ÇŞĞIİÖÜA-Z0-9]+$/.test(value.toUpperCase()) || t("project_id_allowed_char"),
                minLength: {
                  value: 1,
                  message: t("project_id_min_char"),
                },
                maxLength: {
                  value: 10,
                  message: t("project_id_max_char"),
                },
              }}
              render={({ field: { value, ref } }) => (
                <InputField
                  size={embedded ? "md" : "lg"}
                  orientation="vertical"
                  id="identifier"
                  name="identifier"
                  type="text"
                  label="项目 ID"
                  value={value}
                  onChange={handleIdentifierChange}
                  ref={ref}
                  error={errors?.identifier?.message}
                  placeholder={t("project_settings.general.enter_project_id")}
                  disabled={!isAdmin}
                  endIcon={
                    <Tooltip
                      label={t("project_id_tooltip_content")}
                      layout="stacked"
                      side="right"
                      align="start"
                      disabled={isMobile}
                    >
                      <span className="flex cursor-pointer items-center">
                        <InfoOutline className="size-4 text-placeholder" />
                      </span>
                    </Tooltip>
                  }
                />
              )}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel size={embedded ? "md" : "lg"} inset={false} htmlFor="project-customer">
              {t("customer.project_field")}
            </FieldLabel>
            <Controller
              name="customer"
              control={control}
              render={({ field: { value, onChange } }) => (
                <PropelSelect<string>
                  items={customerOptions}
                  value={typeof value === "string" ? value : ""}
                  onValueChange={(customerId) => onChange(customerId === "" ? null : customerId)}
                  itemToStringLabel={(customerId: string) =>
                    customerOptions.find((option) => option.value === customerId)?.label ?? customerId
                  }
                  disabled={!isAdmin}
                >
                  <SelectTrigger
                    id="project-customer"
                    size={embedded ? "md" : "lg"}
                    variant="secondary"
                    placeholder={t("customer.no_customer")}
                    disabled={!isAdmin}
                  />
                  <SelectContent side="bottom" align="start">
                    <SelectList>
                      {customerOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value} size="md" label={option.label} />
                      ))}
                    </SelectList>
                  </SelectContent>
                </PropelSelect>
              )}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel size={embedded ? "md" : "lg"} inset={false} htmlFor="project-status">
              项目状态
            </FieldLabel>
            <Controller
              name="status"
              control={control}
              render={({ field: { value, onChange } }) => {
                const statusValue = (value as TProjectStatus | undefined) ?? "in_progress";
                return (
                  <PropelSelect<TProjectStatus>
                    items={PROJECT_STATUS_OPTIONS}
                    value={statusValue}
                    onValueChange={(nextStatus) => onChange(nextStatus)}
                    itemToStringLabel={(status) =>
                      PROJECT_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status
                    }
                    disabled={!isAdmin}
                  >
                    <SelectTrigger
                      id="project-status"
                      size={embedded ? "md" : "lg"}
                      variant="secondary"
                      disabled={!isAdmin}
                    />
                    <SelectContent side="bottom" align="start">
                      <SelectList>
                        {PROJECT_STATUS_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value} size="md" label={option.label} />
                        ))}
                      </SelectList>
                    </SelectContent>
                  </PropelSelect>
                );
              }}
            />
          </div>
        </div>
        {(!embedded || isAdmin) && (
          <div
            className={embedded ? "flex items-center justify-end gap-3 pt-1" : "flex items-center justify-between py-2"}
          >
            {!embedded && (
              <span className="text-body-xs-regular text-placeholder italic">
                {t("common.created_on")} {renderFormattedDate(project?.created_at)}
              </span>
            )}
            <Button
              variant="primary"
              size={embedded ? "sm" : "md"}
              stretch="auto"
              type="submit"
              label={isLoading ? t("updating") : embedded ? "保存项目信息" : t("common.update_project")}
              loading={isLoading}
              disabled={!isAdmin || (embedded && !isDirty)}
            />
          </div>
        )}
      </div>
    </form>
  );
}
