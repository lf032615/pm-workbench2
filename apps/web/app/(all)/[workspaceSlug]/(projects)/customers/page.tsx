/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { useParams } from "next/navigation";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { List, ListItemLink } from "@makeplane/propel/components/list";
import { BuildingOutline } from "@makeplane/propel/icons";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { CUSTOMER_STAGE_LABELS } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
// services
import { CustomerService } from "@/services/customer.service";

const customerService = new CustomerService();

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
            <div className="px-3 py-2">
              <List>
                {(customers ?? []).map((customer) => (
                  <ListItemLink
                    key={customer.id}
                    href={`/${workspaceSlugString}/customers/${customer.id}`}
                    label={customer.name}
                    startIcon={<BuildingOutline className="size-4 text-tertiary" />}
                    endIcon={
                      <span className="text-caption-sm-regular text-tertiary">
                        {t(CUSTOMER_STAGE_LABELS[customer.stage] ?? "customer.stage.prospect")} ·{" "}
                        {t("customer.count.projects", { value: customer.projects_count })}
                      </span>
                    }
                  />
                ))}
              </List>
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
