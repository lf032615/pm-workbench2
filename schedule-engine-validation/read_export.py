# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""Read a Plane-exported MSPDI file with MPXJ and print what Project would see."""

from __future__ import annotations

import sys
from pathlib import Path

import jpype
import mpxj  # noqa: F401 - registers the bundled MPXJ jars with JPype

jpype.startJVM()

from org.mpxj.reader import UniversalProjectReader  # noqa: E402

path = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / "tmp_export.xml")
project = UniversalProjectReader().read(str(path))

print("file:", path.name)
print("tasks:", project.getTasks().size())
print("resources:", project.getResources().size())
print("assignments:", project.getResourceAssignments().size())

for resource in project.getResources():
    if resource.getName():
        print(f"  resource {resource.getUniqueID()} {resource.getName()} {resource.getEmailAddress()}")

for assignment in project.getResourceAssignments():
    print(
        f"  assignment task={assignment.getTask().getUniqueID()}"
        f" res={assignment.getResource().getUniqueID()}"
        f" work={assignment.getWork()}"
    )

for task in project.getTasks():
    if task.getName():
        print(f"  task {task.getUniqueID()} {task.getName()} {task.getStart()} -> {task.getFinish()} work={task.getWork()}")

print("calendar exceptions:", project.getDefaultCalendar().getCalendarExceptions().size())
