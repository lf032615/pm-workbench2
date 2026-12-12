/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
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
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { TextArea, TextAreaGroup } from "@makeplane/propel/components/text-area";
import { setToast } from "@plane/blocks/toast";
import { CUSTOMER_STAGE_OPTIONS } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { ICustomer, TCustomerStage } from "@plane/types";
// local imports
import { CustomerService } from "@/services/customer.service";
import { FormRow } from "@/components/core/form-row";

const customerService = new CustomerService();

type Props = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  /** Present when editing; absent when creating. */
  customer?: ICustomer | null;
  onSaved: (customer: ICustomer) => void;
};

export const CustomerFormDialog = function CustomerFormDialog(props: Props) {
  const { isOpen, onClose, workspaceSlug, customer, onSaved } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [stage, setStage] = useState<TCustomerStage>("prospect");
  const [website, setWebsite] = useState("");
  const [email, setEmail] = useState("");
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditing = !!customer;

  useEffect(() => {
    if (!isOpen) return;
    setName(customer?.name ?? "");
    setDescription(customer?.description ?? "");
    setStage(customer?.stage ?? "prospect");
    setWebsite(customer?.website ?? "");
    setEmail(customer?.email ?? "");
    setErrorKey(null);
  }, [isOpen, customer]);

  const stageOptions = CUSTOMER_STAGE_OPTIONS.map((option) => ({
    label: t(option.labelTranslationKey),
    value: option.key,
  }));
  const stageLabel = stageOptions.find((option) => option.value === stage)?.label ?? "";

  const handleSubmit = async () => {
    if (!name.trim()) return setErrorKey("customer.errors.name_required");
    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        description,
        stage,
        website: website.trim(),
        email: email.trim(),
      };
      const saved = isEditing
        ? await customerService.updateCustomer(workspaceSlug, customer.id, payload)
        : await customerService.createCustomer(workspaceSlug, payload);
      onSaved(saved);
      setToast({
        type: "success",
        title: isEditing ? t("customer.toasts.updated") : t("customer.toasts.created"),
      });
      onClose();
    } catch {
      setErrorKey(isEditing ? "customer.errors.update_failed" : "customer.errors.create_failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="md">
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>{isEditing ? t("customer.edit_title") : t("customer.create_title")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <FormRow label={t("customer.fields.name")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    type="text"
                    placeholder={t("customer.fields.name_placeholder")}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-label={t("customer.fields.name")}
                  />
                </InputGroup>
              </FormRow>

              <FormRow label={t("customer.fields.description")}>
                <TextAreaGroup resize="none">
                  <TextArea
                    size="xl"
                    surface="field"
                    autoResize
                    maxRows={6}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={t("customer.fields.description_placeholder")}
                    aria-label={t("customer.fields.description")}
                  />
                </TextAreaGroup>
              </FormRow>

              <FormRow label={t("customer.fields.stage")}>
                <Select<TCustomerStage>
                  items={stageOptions}
                  value={stage}
                  onValueChange={(value) => setStage(value ?? "prospect")}
                >
                  <SelectTrigger size="md" variant="ghost" placeholder={stageLabel} />
                  <SelectContent side="bottom" align="start">
                    <SelectList>
                      {stageOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value} size="md" label={option.label} />
                      ))}
                    </SelectList>
                  </SelectContent>
                </Select>
              </FormRow>

              <FormRow label={t("customer.fields.website")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    type="url"
                    placeholder={t("customer.fields.website_placeholder")}
                    value={website}
                    onChange={(event) => setWebsite(event.target.value)}
                    aria-label={t("customer.fields.website")}
                  />
                </InputGroup>
              </FormRow>

              <FormRow label={t("customer.fields.email")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    type="email"
                    placeholder={t("customer.fields.email_placeholder")}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-label={t("customer.fields.email")}
                  />
                </InputGroup>
              </FormRow>

              {errorKey && (
                <div className="rounded-md bg-danger-subtle px-3 py-2 text-body-xs-regular text-danger-primary">
                  {t(errorKey)}
                </div>
              )}
            </div>
          </DialogBody>
        </DialogMain>
        <DialogActions>
          <Button variant="secondary" size="md" stretch="auto" label={t("customer.actions.cancel")} onClick={onClose} />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={isEditing ? t("customer.actions.save") : t("customer.actions.create")}
            loading={isSubmitting}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
};
