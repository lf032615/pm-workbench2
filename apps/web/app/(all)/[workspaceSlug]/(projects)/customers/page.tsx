/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { useParams } from "next/navigation";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { BuildingOutline } from "@makeplane/propel/icons";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { CUSTOMER_STAGE_LABELS } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { ICustomer } from "@plane/types";
// components
import { ListItem } from "@/components/core/list";
import { PageHead } from "@/components/core/page-title";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
// hooks
import { usePlatformOS } from "@/hooks/use-platform-os";
// services
import { CustomerService } from "@/services/customer.service";

const customerService = new CustomerService();

/** 客户行：与模板库、Wiki、成员库共用同一个 ListItem。 */
const CustomerRow = observer(function CustomerRow({ customer }: { customer: ICustomer }) {
  const parentRef = useRef<HTMLDivElement>(null);
  const { isMobile } = usePlatformOS();
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();

  return (
    <ListItem
      title={customer.name}
      itemLink={`/${workspaceSlug?.toString()}/customers/${customer.id}`}
      isMobile={isMobile}
      parentRef={parentRef}
      prependTitleElement={<BuildingOutline className="size-4 text-tertiary" />}
      appendTitleElement={
        <span className="text-caption-sm-regular text-tertiary">
          {t(CUSTOMER_STAGE_LABELS[customer.stage] ?? "customer.stage.prospect")} ·{" "}
          {t("customer.count.projects", { value: customer.projects_count })}
        </span>
      }
    />
  );
});

function CustomersPage() {
  const { workspaceSlug } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  // plane hooks
  const { t } = useTranslation();
  // states
  const [isFormOpen, setIsFormOpen] = useState(false);

  const {
    data: customers,
    isLoading,
    mutate,
  } = useSWR(workspaceSlugString ? `CUSTOMERS_${workspaceSlugString}` : null, () =>
    customerService.getCustomers(workspaceSlugString!)
  );

  return (
    <>
      <PageHead title={t("customer.title")} />
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex h-11 w-full items-center justify-end gap-3 border-b border-subtle px-5 py-3">
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("customer.create")}
            onClick={() => setIsFormOpen(true)}
          />
        </div>

        <div className="vertical-scrollbar scrollbar-lg flex h-full w-full flex-col overflow-y-auto">
          {!isLoading && (customers ?? []).length === 0 ? (
            <div className="grid h-full w-full place-items-center bg-surface-1">
              <EmptyStateDetailed
                title={t("customer.empty.title")}
                description={t("customer.empty.description")}
                assetKey="customer"
                assetClassName="size-40"
                actions={[
                  {
                    label: t("customer.create"),
                    onClick: () => setIsFormOpen(true),
                  },
                ]}
              />
            </div>
          ) : (
            <div className="flex flex-col px-3 py-2">
              {(customers ?? []).map((customer) => (
                <CustomerRow key={customer.id} customer={customer} />
              ))}
            </div>
          )}
        </div>
      </div>

      <CustomerFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        workspaceSlug={workspaceSlugString!}
        onSaved={() => void mutate()}
      />
    </>
  );
}

export default observer(CustomersPage);
