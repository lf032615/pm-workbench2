# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details
"""Probe: how MPXJ schedules auto tasks without predecessors (ASAP vs constraint)."""

from __future__ import annotations

import jpype
import mpxj  # noqa: F401

jpype.startJVM()

from org.mpxj import (  # noqa: E402
    ConstraintType,
    Duration,
    ProjectFile,
    TaskMode,
    TimeUnit,
)
from org.mpxj.cpm import MicrosoftScheduler  # noqa: E402
from java.time import LocalDateTime  # noqa: E402

START = LocalDateTime.of(2027, 1, 4, 8, 0)
LATE = LocalDateTime.of(2027, 2, 1, 8, 0)


def build(mode, constraint=None):
    file = ProjectFile()
    calendar = file.addDefaultBaseCalendar()
    file.setDefaultCalendar(calendar)
    task = file.addTask()
    task.setName("isolated")
    duration = Duration.getInstance(3, TimeUnit.DAYS)
    task.setDuration(duration)
    task.setActualDuration(Duration.getInstance(0, TimeUnit.DAYS))
    task.setRemainingDuration(duration)
    task.setTaskMode(mode)
    task.setStart(LATE)
    task.setFinish(LocalDateTime.of(2027, 2, 3, 17, 0))
    if constraint is not None:
        task.setConstraintType(constraint)
        task.setConstraintDate(LATE)
    return file, task


def show(label, mode, constraint=None):
    file, task = build(mode, constraint)
    MicrosoftScheduler().schedule(file, START)
    print(f"{label}: start={task.getStart()} finish={task.getFinish()}")


show("auto-unlinked", TaskMode.AUTO_SCHEDULED)
show("auto-unlinked-SNET", TaskMode.AUTO_SCHEDULED, ConstraintType.START_NO_EARLIER_THAN)
show("manual-unlinked", TaskMode.MANUALLY_SCHEDULED)
