/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Badge } from "@makeplane/propel/components/badge";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { List, ListItem, ListItemButton } from "@makeplane/propel/components/list";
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
import {
  CalendarOutline,
  ClockOutline,
  DeleteOutline,
  EditOutline,
  PlusSquareOutline,
  UploadOutline,
} from "@makeplane/propel/icons";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
import type { IProjectCalendar, IProjectCalendarException, TCalendarExceptionInput } from "@plane/types";
import { Loader } from "@plane/blocks/skeleton";
// components
import { useProjectCalendar } from "@/hooks/store/use-project-calendar";
import { useUserPermissions, useUserProfile } from "@/hooks/store/user";
// local imports
import { CalendarExceptionsPanel } from "./exceptions-panel";
import { CalendarMonthGrid } from "./calendar-month-grid";
import { CreateCalendarDialog } from "./create-calendar-dialog";
import { ExceptionEditorDialog } from "./exception-editor-dialog";
import type { TExceptionDraft } from "./exception-editor-dialog";
import { PublicHolidayDialog } from "./public-holiday-dialog";
import { formatWorkingDays, enumerateDateKeys } from "./helper";
import { WorkingDaysEditor } from "./working-days-editor";

type TCalendarRootProps = {
  embedded?: boolean;
};

export const CalendarRoot = observer(function CalendarRoot(props: TCalendarRootProps) {
  const { embedded = false } = props;
  const { workspaceSlug, projectId } = useParams();
  const ws = workspaceSlug?.toString() ?? "";
  const pid = projectId?.toString() ?? "";

  // store hooks
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  const { data: userProfile } = useUserProfile();
  const {
    loader,
    error,
    calendarMap,
    publicHolidayCountries,
    getCalendarsByProjectId,
    getDefaultCalendar,
    fetchCalendars,
    createCalendar,
    updateCalendar,
    deleteCalendar,
    saveExceptions,
    fetchPublicHolidayCountries,
    seedPublicHolidays,
  } = useProjectCalendar();

  // local state
  const [selectedCalendarId, setSelectedCalendarId] = useState<string | null>(null);
  const [viewDate, setViewDate] = useState(() => new Date());
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [exceptionDraft, setExceptionDraft] = useState<TExceptionDraft | null>(null);
  const [isEditingException, setIsEditingException] = useState(false);
  // The range the edited row used to cover, so shrinking it drops the days that fell out
  const [editingRange, setEditingRange] = useState<{ start: string; end: string } | null>(null);
  const [isExceptionOpen, setIsExceptionOpen] = useState(false);
  const [savingWorkingDays, setSavingWorkingDays] = useState(false);
  // Renaming the calendar: the title turns into an input, Enter or blur saves, Escape drops the edit
  const [isRenaming, setIsRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const cancelRenameRef = useRef(false);

  const canManage = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.PROJECT, ws, pid);

  const calendars = getCalendarsByProjectId(pid);
  const defaultCalendar = getDefaultCalendar(pid);
  const selectedCalendar = useMemo(() => {
    if (selectedCalendarId && calendarMap[selectedCalendarId]) return calendarMap[selectedCalendarId];
    return defaultCalendar;
  }, [selectedCalendarId, calendarMap, defaultCalendar]);

  useEffect(() => {
    if (!ws || !pid) return;
    void fetchCalendars(ws, pid);
  }, [ws, pid, fetchCalendars]);

  useEffect(() => {
    if (!ws || !pid || !isImportOpen) return;
    void fetchPublicHolidayCountries(ws, pid);
  }, [ws, pid, isImportOpen, fetchPublicHolidayCountries]);

  // Focus the rename field once it is on screen, with the old name pre-selected for overtyping
  useEffect(() => {
    if (!isRenaming) return;
    const input = document.querySelector<HTMLInputElement>("[data-calendar-rename]");
    input?.focus();
    input?.select();
  }, [isRenaming]);

  const handleWorkingDaysChange = useCallback(
    async (workingDays: IProjectCalendar["working_days"]) => {
      if (!selectedCalendar || savingWorkingDays) return;
      setSavingWorkingDays(true);
      try {
        await updateCalendar(ws, pid, selectedCalendar.id, { working_days: workingDays });
      } finally {
        setSavingWorkingDays(false);
      }
    },
    [selectedCalendar, savingWorkingDays, updateCalendar, ws, pid]
  );

  const handlePromoteDefault = useCallback(async () => {
    if (!selectedCalendar || selectedCalendar.is_default) return;
    await updateCalendar(ws, pid, selectedCalendar.id, { is_default: true });
  }, [selectedCalendar, updateCalendar, ws, pid]);

  const startRename = useCallback(() => {
    if (!selectedCalendar || !canManage) return;
    setNameDraft(selectedCalendar.name);
    cancelRenameRef.current = false;
    setIsRenaming(true);
  }, [selectedCalendar, canManage]);

  const commitRename = useCallback(async () => {
    if (cancelRenameRef.current) {
      cancelRenameRef.current = false;
      setIsRenaming(false);
      return;
    }
    const nextName = nameDraft.trim();
    // An empty or unchanged name is not a rename, so it just closes the editor
    if (!selectedCalendar || !nextName || nextName === selectedCalendar.name) {
      setIsRenaming(false);
      return;
    }
    try {
      await updateCalendar(ws, pid, selectedCalendar.id, { name: nextName });
    } finally {
      setIsRenaming(false);
    }
  }, [nameDraft, selectedCalendar, updateCalendar, ws, pid]);

  const handleSaveException = useCallback(
    async (draft: TExceptionDraft) => {
      if (!selectedCalendar) return;
      // The API stores one row per date, so a range is written as one row per day it covers
      const rangeKeys = enumerateDateKeys(draft.date, draft.endDate || draft.date);
      if (rangeKeys.length === 0) throw new Error("project_calendars.invalid_date_range");
      // Editing replaces what the row used to cover, so a shortened range leaves no stale days
      const replacedKeys = editingRange ? enumerateDateKeys(editingRange.start, editingRange.end) : [];
      const replacedSet = new Set([...replacedKeys, ...rangeKeys]);
      const next: TCalendarExceptionInput[] = (selectedCalendar.exceptions ?? [])
        .filter((item) => !replacedSet.has(item.date))
        .map((item) => ({
          date: item.date,
          name: item.name,
          working: item.working,
          source: item.source,
        }));
      rangeKeys.forEach((date) => {
        next.push({ date, name: draft.name, working: draft.working, source: draft.source });
      });
      await saveExceptions(ws, pid, selectedCalendar.id, next);
    },
    [selectedCalendar, saveExceptions, ws, pid, editingRange]
  );

  const handleDeleteException = useCallback(
    async (exceptions: IProjectCalendarException[]) => {
      if (!selectedCalendar || exceptions.length === 0) return;
      const removedDates = new Set(exceptions.map((item) => item.date));
      const next = (selectedCalendar.exceptions ?? [])
        .filter((item) => !removedDates.has(item.date))
        .map((item) => ({ date: item.date, name: item.name, working: item.working, source: item.source }));
      await saveExceptions(ws, pid, selectedCalendar.id, next);
    },
    [selectedCalendar, saveExceptions, ws, pid]
  );

  const openNewException = useCallback((startKey?: string, endKey?: string) => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
      today.getDate()
    ).padStart(2, "0")}`;
    setExceptionDraft({
      date: startKey ?? todayKey,
      endDate: endKey ?? startKey ?? todayKey,
      name: "",
      working: false,
      source: "custom",
    });
    setIsEditingException(false);
    setEditingRange(null);
    setIsExceptionOpen(true);
  }, []);

  const takenDates = useMemo(
    () => new Set((selectedCalendar?.exceptions ?? []).map((item) => item.date)),
    [selectedCalendar]
  );

  if (!ws || !pid) return null;

  if (!loader && !error && calendars.length === 0) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-3 p-8 text-center",
          embedded ? "min-h-[220px]" : "h-full"
        )}
      >
        <CalendarOutline className="size-6 text-tertiary" />
        <p className="text-body-sm-medium text-primary">{t("project_calendars.no_calendars_title")}</p>
        <p className="text-body-xs-regular text-tertiary">{t("project_calendars.no_calendars_description")}</p>
        {canManage && (
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("project_calendars.new_calendar")}
            onClick={() => setIsCreateOpen(true)}
          />
        )}
        <CreateCalendarDialog
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          onSubmit={async (payload) => {
            await createCalendar(ws, pid, payload);
          }}
          isFirstCalendar
        />
      </div>
    );
  }

  return (
    <div className={cn("flex min-h-0 gap-4", embedded ? "min-h-[520px]" : "h-full p-4 lg:p-6")}>
      {/* Calendar list */}
      <aside className="hidden w-60 shrink-0 flex-col gap-3 lg:flex">
        <div className="flex items-center justify-between px-2">
          <span className="text-body-xs-medium text-secondary">{t("project_calendars.list_title")}</span>
          <span className="text-caption-sm-regular text-tertiary">{calendars.length}</span>
        </div>
        <List gap="0.5">
          {calendars.map((calendar) => {
            const isActive = calendar.id === selectedCalendar?.id;
            return (
              <ListItem key={calendar.id} density="compact">
                <ListItemButton
                  startIcon={<Icon icon={CalendarOutline} />}
                  label={calendar.name}
                  count={
                    calendar.is_default ? (
                      <Badge size="xs" variant="brand" label={t("project_calendars.default_badge")} />
                    ) : undefined
                  }
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setSelectedCalendarId(calendar.id)}
                />
              </ListItem>
            );
          })}
        </List>
        <p className="mt-auto px-2 text-caption-sm-regular leading-5 text-tertiary">
          {t("project_calendars.assignment_hint")}
        </p>
      </aside>

      {/* Detail */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
        {selectedCalendar ? (
          <>
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {isRenaming ? (
                    <div className="w-64">
                      <InputGroup size="lg">
                        <Input
                          size="lg"
                          data-calendar-rename="true"
                          value={nameDraft}
                          onChange={(event) => setNameDraft(event.target.value)}
                          onBlur={() => void commitRename()}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              // Blur is the single save path, so Enter and click-away behave the same
                              event.currentTarget.blur();
                            } else if (event.key === "Escape") {
                              cancelRenameRef.current = true;
                              event.currentTarget.blur();
                            }
                          }}
                          placeholder={t("project_calendars.name_placeholder_calendar")}
                          aria-label={t("project_calendars.rename_calendar")}
                        />
                      </InputGroup>
                    </div>
                  ) : (
                    <>
                      <h1 className="text-body-lg-medium text-primary">{selectedCalendar.name}</h1>
                      {canManage && (
                        <IconButton
                          variant="ghost"
                          size="sm"
                          aria-label={t("project_calendars.rename_calendar")}
                          icon={<Icon icon={EditOutline} />}
                          onClick={startRename}
                        />
                      )}
                    </>
                  )}
                  {selectedCalendar.is_default && (
                    <Badge size="sm" variant="brand" label={t("project_calendars.default_badge")} />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-caption-sm-regular text-tertiary">
                  <span className="flex items-center gap-1">
                    <ClockOutline className="size-3.5" />
                    {formatWorkingDays(selectedCalendar.working_days, t)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {canManage && !selectedCalendar.is_default && (
                  <Button
                    variant="secondary"
                    size="md"
                    stretch="auto"
                    label={t("project_calendars.set_as_default")}
                    onClick={() => void handlePromoteDefault()}
                  />
                )}
                {canManage && calendars.length > 1 && (
                  <IconButton
                    variant="ghost"
                    size="md"
                    aria-label={t("project_calendars.delete_calendar")}
                    icon={<Icon icon={DeleteOutline} />}
                    onClick={() => setIsDeleteOpen(true)}
                  />
                )}
                <Button
                  variant="secondary"
                  size="md"
                  stretch="auto"
                  icon={<Icon icon={UploadOutline} />}
                  label={t("project_calendars.import_public_holidays")}
                  disabled={!canManage}
                  onClick={() => setIsImportOpen(true)}
                />
                <Button
                  variant="primary"
                  size="md"
                  stretch="auto"
                  icon={<Icon icon={PlusSquareOutline} />}
                  label={t("project_calendars.new_calendar")}
                  disabled={!canManage}
                  onClick={() => setIsCreateOpen(true)}
                />
              </div>
            </header>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)]">
              {/* Left column: the weekly rhythm sits on top of the month, both the same width */}
              <div className="flex min-w-0 flex-col gap-4">
                <div className="rounded-lg border border-subtle bg-layer-2 px-4 py-3">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-body-xs-medium text-secondary">
                      {t("project_calendars.weekly_working_days")}
                    </span>
                    {savingWorkingDays && (
                      <span className="text-caption-sm-regular text-tertiary">{t("project_calendars.saving")}</span>
                    )}
                  </div>
                  <WorkingDaysEditor
                    workingDays={selectedCalendar.working_days}
                    onChange={(days) => void handleWorkingDaysChange(days)}
                    disabled={!canManage}
                  />
                </div>
                <CalendarMonthGrid
                  calendar={selectedCalendar}
                  year={viewDate.getFullYear()}
                  month={viewDate.getMonth()}
                  onMonthChange={(year, month) => setViewDate(new Date(year, month, 1))}
                  onSelectRange={(startKey, endKey) => canManage && openNewException(startKey, endKey)}
                  weekStartsOn={userProfile?.start_of_the_week}
                  readOnly={!canManage}
                />
              </div>
              <CalendarExceptionsPanel
                calendar={selectedCalendar}
                onAdd={() => openNewException()}
                onEdit={(exceptions) => {
                  const first = exceptions[0];
                  const last = exceptions[exceptions.length - 1];
                  if (!first) return;
                  setExceptionDraft({
                    date: first.date,
                    endDate: last.date,
                    name: first.name,
                    working: first.working,
                    source: first.source,
                  });
                  setEditingRange({ start: first.date, end: last.date });
                  setIsEditingException(true);
                  setIsExceptionOpen(true);
                }}
                onDelete={(exceptions) => void handleDeleteException(exceptions)}
                readOnly={!canManage}
                pending={loader}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col gap-4 p-4">
            <Loader className="flex items-center justify-between gap-3">
              <Loader.Item height="32px" width="200px" />
              <Loader.Item height="32px" width="120px" />
            </Loader>
            <Loader className="flex-1">
              <Loader.Item height="100%" width="100%" />
            </Loader>
          </div>
        )}
      </main>

      <CreateCalendarDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={async (payload) => {
          const calendar = await createCalendar(ws, pid, payload);
          setSelectedCalendarId(calendar.id);
        }}
        isFirstCalendar={calendars.length === 0}
      />

      <ExceptionEditorDialog
        isOpen={isExceptionOpen}
        onClose={() => {
          setIsExceptionOpen(false);
          setExceptionDraft(null);
          setEditingRange(null);
        }}
        initial={isEditingException ? exceptionDraft : null}
        defaultDate={!isEditingException ? (exceptionDraft?.date ?? undefined) : undefined}
        defaultEndDate={!isEditingException ? (exceptionDraft?.endDate ?? undefined) : undefined}
        onSubmit={handleSaveException}
        takenDates={takenDates}
      />

      <PublicHolidayDialog
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        countries={publicHolidayCountries}
        onPreview={async ({ country, year, overwrite }) => {
          if (!selectedCalendar) throw new Error("no calendar");
          return seedPublicHolidays(ws, pid, selectedCalendar.id, { country, year, overwrite, preview: true });
        }}
        onApply={async ({ country, year, overwrite }) => {
          if (!selectedCalendar) throw new Error("no calendar");
          return seedPublicHolidays(ws, pid, selectedCalendar.id, { country, year, overwrite, preview: false });
        }}
      />

      <Dialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          if (!open) setIsDeleteOpen(false);
        }}
      >
        <DialogContent size="md">
          <DialogMain>
            <DialogHeader>
              <DialogHeading>
                <DialogTitle>{t("project_calendars.delete_calendar_title")}</DialogTitle>
              </DialogHeading>
            </DialogHeader>
            <DialogBody tabIndex={0}>
              <p className="text-body-xs-regular text-secondary">
                {t("project_calendars.delete_calendar_description", { name: selectedCalendar?.name ?? "" })}
              </p>
            </DialogBody>
          </DialogMain>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              stretch="auto"
              label={t("project_calendars.cancel")}
              onClick={() => setIsDeleteOpen(false)}
            />
            <Button
              variant="danger"
              size="md"
              stretch="auto"
              label={t("project_calendars.delete")}
              onClick={async () => {
                if (!selectedCalendar) return;
                await deleteCalendar(ws, pid, selectedCalendar.id);
                setSelectedCalendarId(null);
                setIsDeleteOpen(false);
              }}
            />
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
});
