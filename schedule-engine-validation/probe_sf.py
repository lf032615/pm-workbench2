# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details
"""Probe: does MPXJ MicrosoftScheduler support SF (start-to-finish) links and SF+lag?"""

from __future__ import annotations

import jpype
import mpxj  # noqa: F401

jpype.startJVM()

from org.mpxj import (  # noqa: E402
    Duration,
    ProjectFile,
    Relation,
    RelationType,
    TimeUnit,
)
from org.mpxj.cpm import MicrosoftScheduler  # noqa: E402
from org.mpxj.reader import UniversalProjectReader  # noqa: E402
from org.mpxj.writer import FileFormat, UniversalProjectWriter  # noqa: E402
from java.time import LocalDateTime  # noqa: E402

START = LocalDateTime.of(2027, 1, 4, 8, 0)


def new_project():
    file = ProjectFile()
    calendar = file.addDefaultBaseCalendar()
    file.setDefaultCalendar(calendar)
    return file


def add_task(parent, name, days):
    task = parent.addTask()
    task.setName(name)
    duration = Duration.getInstance(days, TimeUnit.DAYS)
    task.setDuration(duration)
    task.setActualDuration(Duration.getInstance(0, TimeUnit.DAYS))
    task.setRemainingDuration(duration)
    return task


def link(successor, predecessor, lag_days=0, relation_type=RelationType.START_FINISH):
    builder = (
        Relation.Builder()
        .predecessorTask(predecessor)
        .type(relation_type)
        .lag(Duration.getInstance(lag_days, TimeUnit.DAYS))
    )
    successor.addPredecessor(builder)


def probe(label, lag_days=0, successor_start=None):
    file = new_project()
    pred = add_task(file, "A-pred", 3)
    succ = add_task(file, "B-succ", 2)
    if successor_start is not None:
        succ.setStart(successor_start)
        succ.setFinish(successor_start.plusDays(1).withHour(17))
    link(succ, pred, lag_days)
    try:
        MicrosoftScheduler().schedule(file, START)
        print(f"{label}: pred={pred.getStart()}..{pred.getFinish()} | succ={succ.getStart()}..{succ.getFinish()}")
    except Exception as error:  # noqa: BLE001
        print(f"{label}: EXCEPTION {error}")


probe("SF-0D")
probe("SF+1D", 1)
probe("SF-1D", -1)
probe("SF-0D-late-succ", 0, LocalDateTime.of(2027, 1, 20, 8, 0))

file = new_project()
pred = add_task(file, "A-pred", 3)
succ = add_task(file, "B-succ", 2)
link(succ, pred, 0)
MicrosoftScheduler().schedule(file, START)
UniversalProjectWriter(FileFormat.MSPDI).write(file, "results/probe-sf.xml")
import xml.etree.ElementTree as ET  # noqa: E402

root = ET.parse("results/probe-sf.xml").getroot()
ns = {"m": "http://schemas.microsoft.com/project"}
for task in root.findall(".//m:Task", ns):
    name = task.findtext("m:Name", namespaces=ns)
    for pl in task.findall("m:PredecessorLink", ns):
        print(
            "MSPDI",
            name,
            "PredecessorUID=", pl.findtext("m:PredecessorUID", namespaces=ns),
            "Type=", pl.findtext("m:Type", namespaces=ns),
            "LinkLag=", pl.findtext("m:LinkLag", namespaces=ns),
            "LagFormat=", pl.findtext("m:LagFormat", namespaces=ns),
        )
back = UniversalProjectReader().read("results/probe-sf.xml")
for task in back.getAllTasks():
    for rel in task.getPredecessors():
        print("READBACK", task.getName(), rel.getType(), rel.getLag())
