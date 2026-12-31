/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { useParams, useRouter } from "next/navigation";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { Tab, Tabs, TabsList } from "@makeplane/propel/components/tabs";
import { BuildingOutline, PagesOutline, ProjectsOutline } from "@makeplane/propel/icons";
import { EmptyStateCompact } from "@plane/blocks/empty-state";
import { setToast } from "@plane/blocks/toast";
import { CUSTOMER_STAGE_LABELS, type TCustomerTab } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { ICustomerOverview } from "@plane/types";
import { cn } from "@plane/utils";
// components
import { ListItem } from "@/components/core/list";
import { PageHead } from "@/components/core/page-title";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
import { LinkProjectsDialog } from "@/components/customers/link-projects-dialog";
// hooks
import { usePlatformOS } from "@/hooks/use-platform-os";
// services
import { CustomerService } from "@/services/customer.service";

const customerService = new CustomerService();

type TResourceRowProps = {
  href: string;
  title: string;
  icon: React.ReactNode;
  trailing?: React.ReactNode;
};

/** 客户下的项目 / 工作项 / 页面行：与模板库、Wiki、成员库共用同一个 ListItem。 */
function ResourceRow({ href, title, icon, trailing }: TResourceRowProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const { isMobile } = usePlatformOS();

  return (
    <ListItem
      title={title}
      itemLink={href}
      isMobile={isMobile}
      parentRef={parentRef}
      prependTitleElement={icon}
      appendTitleElement={
        trailing ? <span className="truncate text-caption-sm-regular text-tertiary">{trailing}</span> : undefined
      }
    />
  );
}

const CUSTOMER_TAB_KEYS: { key: TCustomerTab; labelKey: string }[] = [
  { key: "overview", labelKey: "customer.tabs.overview" },
  { key: "work_items", labelKey: "customer.tabs.work_items" },
  { key: "projects", labelKey: "customer.tabs.projects" },
  { key: "pages", labelKey: "customer.tabs.pages" },
  { key: "wiki", labelKey: "customer.tabs.wiki" },
];

function CustomerDetailPage() {
  const { workspaceSlug, customerId } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  const customerIdString = customerId?.toString();
  const router = useRouter();
  // plane hooks
  const { t } = useTranslation();
  // states
  const [activeTab, setActiveTab] = useState<TCustomerTab>("overview");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data: overview, mutate } = useSWR<ICustomerOverview>(
    workspaceSlugString && customerIdString ? `CUSTOMER_OVERVIEW_${workspaceSlugString}_${customerIdString}` : null,
    () => customerService.getCustomerOverview(workspaceSlugString!, customerIdString!)
  );

  const customer = overview?.customer;
  const projects = overview?.projects ?? [];
  const pages = overview?.pages ?? [];
  const projectPages = pages.filter((page) => page.type === "project");
  const wikiPages = pages.filter((page) => page.type === "wiki");
  const workItems = overview?.work_items ?? [];
  const rollup = overview?.rollup;

  const handleDelete = async () => {
    if (!workspaceSlugString || !customerIdString) return;
    setIsDeleting(true);
    try {
      await customerService.deleteCustomer(workspaceSlugString, customerIdString);
      setToast({ type: "success", title: t("customer.toasts.deleted") });
      router.push(`/${workspaceSlugString}/customers/`);
    } catch {
      setToast({ type: "error", title: t("customer.errors.delete_failed") });
    } finally {
      setIsDeleting(false);
      setIsDeleteOpen(false);
    }
  };

  if (!customer) return null;

  const rollupCards = [
    { key: "total", label: t("customer.rollup.total"), value: rollup?.total ?? 0 },
    { key: "completed", label: t("customer.rollup.completed"), value: rollup?.completed ?? 0 },
    { key: "open", label: t("customer.rollup.open"), value: rollup?.open ?? 0 },
    { key: "overdue", label: t("customer.rollup.overdue"), value: rollup?.overdue ?? 0 },
  ];

  return (
    <>
      <PageHead title={customer.name} />
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-subtle px-5 pt-4 pb-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-md border border-subtle bg-surface-1">
                <BuildingOutline className="size-5 text-tertiary" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-h4-semibold text-primary">{customer.name}</h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-body-xs-regular text-tertiary">
                  <span className="rounded-full border border-subtle px-2 py-0.5 text-caption-sm-regular text-secondary">
                    {t(CUSTOMER_STAGE_LABELS[customer.stage] ?? "customer.stage.prospect")}
                  </span>
                  {customer.website && (
                    <a
                      href={customer.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-secondary hover:text-primary"
                    >
                      {customer.website}
                    </a>
                  )}
                  {customer.email && <span>{customer.email}</span>}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                stretch="auto"
                label={t("customer.actions.edit")}
                onClick={() => setIsEditOpen(true)}
              />
              <Button
                variant="danger-outline"
                size="md"
                stretch="auto"
                label={t("customer.actions.delete")}
                onClick={() => setIsDeleteOpen(true)}
              />
            </div>
          </div>

          <Tabs variant="underline" value={activeTab} onValueChange={(value) => setActiveTab(value as TCustomerTab)}>
            <TabsList>
              {CUSTOMER_TAB_KEYS.map((tab) => (
                <Tab key={tab.key} value={tab.key} label={t(tab.labelKey)} />
              ))}
            </TabsList>
          </Tabs>
        </div>

        <div className="vertical-scrollbar scrollbar-lg flex h-full w-full flex-col gap-6 overflow-y-auto px-5 py-5">
          {activeTab === "overview" && (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {rollupCards.map((card) => (
                  <div key={card.key} className="rounded-lg border border-subtle px-4 py-3">
                    <div className="text-caption-sm-regular text-tertiary">{card.label}</div>
                    <div className="mt-1 text-h5-semibold text-primary">{card.value}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2">
                <h2 className="text-body-sm-medium text-secondary">{t("customer.fields.description")}</h2>
                {customer.description ? (
                  <p className="text-body-sm-regular whitespace-pre-line text-secondary">{customer.description}</p>
                ) : (
                  <p className="text-body-sm-regular text-tertiary">{t("customer.empty.no_description")}</p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <h2 className="text-body-sm-medium text-secondary">{t("customer.tabs.projects")}</h2>
                {projects.length === 0 ? (
                  <p className="text-body-sm-regular text-tertiary">{t("customer.empty.projects")}</p>
                ) : (
                  <div className="flex flex-col">
                    {projects.map((project) => (
                      <ResourceRow
                        key={project.id}
                        href={`/${workspaceSlugString}/projects/${project.id}/overview/`}
                        title={project.name}
                        icon={<ProjectsOutline className="size-4 text-tertiary" />}
                        trailing={`${project.completed_work_items}/${project.total_work_items}`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "work_items" && (
            <div className="flex flex-col gap-3">
              <h2 className="text-body-sm-medium text-secondary">{t("customer.tabs.work_items")}</h2>
              {workItems.length === 0 ? (
                <EmptyStateCompact
                  assetKey="work-item"
                  title={t("customer.empty.work_items")}
                  description={t("customer.empty.work_items_hint")}
                  rootClassName="h-auto py-10"
                />
              ) : (
                <div className="flex flex-col">
                  {workItems.map((item) => (
                    <ResourceRow
                      key={item.id}
                      href={`/${workspaceSlugString}/browse/${item.project_identifier}-${item.sequence_id}/`}
                      title={`${item.project_identifier}-${item.sequence_id} ${item.name}`}
                      icon={
                        <span
                          className={cn("size-2 shrink-0 rounded-full border border-subtle", {
                            "bg-layer-3": !item.state?.color,
                          })}
                          style={item.state?.color ? { backgroundColor: item.state.color } : undefined}
                        />
                      }
                      trailing={item.target_date ?? ""}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "projects" && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-body-sm-medium text-secondary">{t("customer.tabs.projects")}</h2>
                <Button
                  variant="secondary"
                  size="md"
                  stretch="auto"
                  label={t("customer.link_projects")}
                  onClick={() => setIsLinkOpen(true)}
                />
              </div>
              {projects.length === 0 ? (
                <EmptyStateCompact
                  assetKey="project"
                  title={t("customer.empty.projects")}
                  description={t("customer.empty.projects_hint")}
                  rootClassName="h-auto py-10"
                />
              ) : (
                <div className="flex flex-col">
                  {projects.map((project) => (
                    <ResourceRow
                      key={project.id}
                      href={`/${workspaceSlugString}/projects/${project.id}/overview/`}
                      title={project.name}
                      icon={<ProjectsOutline className="size-4 text-tertiary" />}
                      trailing={`${project.completed_work_items}/${project.total_work_items}`}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "pages" && (
            <div className="flex flex-col gap-3">
              {projectPages.length === 0 ? (
                <EmptyStateCompact
                  assetKey="page"
                  title={t("customer.empty.pages")}
                  description={t("customer.empty.pages_hint")}
                  rootClassName="h-auto py-10"
                />
              ) : (
                <div className="flex flex-col">
                  {projectPages.map((page) => (
                    <ResourceRow
                      key={page.id}
                      href={`/${workspaceSlugString}/projects/${page.project_id}/pages/${page.id}`}
                      title={page.name}
                      icon={<PagesOutline className="size-4 text-tertiary" />}
                      trailing={page.project_name ?? ""}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "wiki" && (
            <div className="flex flex-col gap-3">
              {wikiPages.length === 0 ? (
                <EmptyStateCompact
                  assetKey="page"
                  title={t("customer.empty.wiki")}
                  description={t("customer.empty.wiki_hint")}
                  rootClassName="h-auto py-10"
                />
              ) : (
                <div className="flex flex-col">
                  {wikiPages.map((page) => (
                    <ResourceRow
                      key={page.id}
                      href={`/${workspaceSlugString}/wiki/${page.id}`}
                      title={page.name}
                      icon={<PagesOutline className="size-4 text-tertiary" />}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <CustomerFormDialog
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        workspaceSlug={workspaceSlugString!}
        customer={customer}
        onSaved={() => void mutate()}
      />

      <LinkProjectsDialog
        isOpen={isLinkOpen}
        onClose={() => setIsLinkOpen(false)}
        workspaceSlug={workspaceSlugString!}
        customerId={customerIdString!}
        linkedProjectIds={projects.map((project) => project.id)}
        onSaved={() => void mutate()}
      />

      <Dialog open={isDeleteOpen} onOpenChange={(open) => setIsDeleteOpen(open)}>
        <DialogContent size="sm">
          <DialogMain>
            <DialogHeader>
              <DialogHeading>
                <DialogTitle>{t("customer.delete_title")}</DialogTitle>
              </DialogHeading>
            </DialogHeader>
            <DialogBody>
              <p className="text-body-sm-regular text-secondary">{t("customer.delete_confirmation")}</p>
            </DialogBody>
          </DialogMain>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              stretch="auto"
              label={t("customer.actions.cancel")}
              onClick={() => setIsDeleteOpen(false)}
            />
            <Button
              variant="danger"
              size="md"
              stretch="auto"
              label={t("customer.actions.delete")}
              loading={isDeleting}
              onClick={() => void handleDelete()}
            />
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default observer(CustomerDetailPage);
