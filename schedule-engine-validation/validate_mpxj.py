# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""Reproducible MPXJ MicrosoftScheduler validation; does not modify Plane code."""

from __future__ import annotations

import json
import time
import xml.etree.ElementTree as ET
from pathlib import Path

import jpype
import mpxj  # noqa: F401 - registers the bundled MPXJ jars with JPype

jpype.startJVM()

from org.mpxj import (  # noqa: E402
    ConstraintType,
    Duration,
    ProjectFile,
    Relation,
    RelationType,
    TaskMode,
    TimeUnit,
)
from org.mpxj.cpm import MicrosoftScheduler  # noqa: E402
from org.mpxj.reader import UniversalProjectReader  # noqa: E402
from org.mpxj.writer import FileFormat, UniversalProjectWriter  # noqa: E402
from java.time import LocalDate, LocalDateTime  # noqa: E402

ROOT = Path(__file__).resolve().parent
RESULTS = ROOT / "results"
RESULTS.mkdir(exist_ok=True)
START = LocalDateTime.of(2027, 1, 4, 8, 0)
CHECKS: list[dict] = []
PERFORMANCE: dict = {}


def new_project(holidays=()):
    file = ProjectFile()
    calendar = file.addDefaultBaseCalendar()
    calendar.setName("Standard")
    file.setDefaultCalendar(calendar)
    for year, month, day in holidays:
        calendar.addCalendarException(LocalDate.of(year, month, day))
    return file, calendar


def add_task(parent, name, days):
    task = parent.addTask()
    task.setName(name)
    duration = Duration.getInstance(days, TimeUnit.DAYS)
    task.setDuration(duration)
    task.setActualDuration(Duration.getInstance(0, TimeUnit.DAYS))
    task.setRemainingDuration(duration)
    return task


def link(successor, predecessor, lag_days=0, relation_type=RelationType.FINISH_START):
    builder = (
        Relation.Builder()
        .predecessorTask(predecessor)
        .type(relation_type)
        .lag(Duration.getInstance(lag_days, TimeUnit.DAYS))
    )
    successor.addPredecessor(builder)


def schedule(file):
    MicrosoftScheduler().schedule(file, START)


def dt(value):
    return None if value is None else str(value.toString())


def task_result(task):
    return {
        "id": int(task.getID().intValue()),
        "name": str(task.getName()),
        "start": dt(task.getStart()),
        "finish": dt(task.getFinish()),
        "duration": str(task.getDuration().toString()),
        "wbs": None if task.getWBS() is None else str(task.getWBS()),
        "outline_level": None if task.getOutlineLevel() is None else int(task.getOutlineLevel().intValue()),
    }


def check(case, field, actual, expected):
    passed = actual == expected
    CHECKS.append({"case": case, "field": field, "expected": expected, "actual": actual, "passed": passed})
    print(f"{'PASS' if passed else 'FAIL'} | {case} | {field} | expected={expected} | actual={actual}")


def simple_fs_case(case, lag_days, holidays=(), successor_calendar_holiday=None):
    file, calendar = new_project(holidays)
    predecessor = add_task(file, "A", 3)
    successor = add_task(file, "B", 2)
    if successor_calendar_holiday:
        derived = file.addDefaultDerivedCalendar()
        derived.setParent(calendar)
        derived.setName("Successor calendar")
        derived.addCalendarException(LocalDate.of(*successor_calendar_holiday))
        successor.setCalendar(derived)
    link(successor, predecessor, lag_days)
    schedule(file)
    return predecessor, successor


def run_date_cases():
    predecessor, successor = simple_fs_case("fs_plus_2_workdays", 2)
    check("fs_plus_2_workdays", "predecessor", [dt(predecessor.getStart()), dt(predecessor.getFinish())], ["2027-01-04T08:00", "2027-01-06T17:00"])
    check("fs_plus_2_workdays", "successor", [dt(successor.getStart()), dt(successor.getFinish())], ["2027-01-11T08:00", "2027-01-12T17:00"])

    file, _ = new_project()
    a = add_task(file, "Friday", 1)
    b = add_task(file, "Monday", 1)
    # Schedule from Thursday so the first task is placed on Friday via a constraint.
    a.setConstraintType(ConstraintType.START_NO_EARLIER_THAN)
    a.setConstraintDate(LocalDateTime.of(2027, 1, 8, 8, 0))
    link(b, a)
    schedule(file)
    check("fs_cross_weekend", "successor", [dt(b.getStart()), dt(b.getFinish())], ["2027-01-11T08:00", "2027-01-11T17:00"])

    _, successor = simple_fs_case("fs_minus_1_workday", -1)
    check("fs_minus_1_workday", "successor", [dt(successor.getStart()), dt(successor.getFinish())], ["2027-01-06T08:00", "2027-01-07T17:00"])

    file, _ = new_project(holidays=[(2027, 1, 15)])
    a = add_task(file, "Before holiday", 2)
    b = add_task(file, "After holiday", 2)
    a.setConstraintType(ConstraintType.START_NO_EARLIER_THAN)
    a.setConstraintDate(LocalDateTime.of(2027, 1, 13, 8, 0))
    link(b, a, 1)
    schedule(file)
    check("holiday_lag", "predecessor", [dt(a.getStart()), dt(a.getFinish())], ["2027-01-13T08:00", "2027-01-14T17:00"])
    check("holiday_lag", "successor", [dt(b.getStart()), dt(b.getFinish())], ["2027-01-19T08:00", "2027-01-20T17:00"])

    _, successor = simple_fs_case("successor_calendar_exception", 0, successor_calendar_holiday=(2027, 1, 7))
    # Normal FS start would be Thursday 7 Jan; the successor-only exception moves it to Friday 8 Jan.
    check("successor_calendar_exception", "successor", [dt(successor.getStart()), dt(successor.getFinish())], ["2027-01-08T08:00", "2027-01-11T17:00"])


def run_multi_and_chain_cases():
    file, _ = new_project()
    a = add_task(file, "A", 2)
    b = add_task(file, "B", 4)
    c = add_task(file, "C", 1)
    link(c, a, 1)
    link(c, b)
    schedule(file)
    check("multiple_predecessors", "latest_constraint_wins", [dt(c.getStart()), dt(c.getFinish())], ["2027-01-08T08:00", "2027-01-08T17:00"])

    file, _ = new_project()
    a = add_task(file, "A", 2)
    b = add_task(file, "B", 2)
    c = add_task(file, "C", 1)
    link(b, a, 1)
    link(c, b)
    schedule(file)
    check("dependency_chain", "B", [dt(b.getStart()), dt(b.getFinish())], ["2027-01-07T08:00", "2027-01-08T17:00"])
    check("dependency_chain", "C", [dt(c.getStart()), dt(c.getFinish())], ["2027-01-11T08:00", "2027-01-11T17:00"])

    file, _ = new_project()
    a = add_task(file, "A", 3)
    b = add_task(file, "B", 2)
    link(b, a, 1, RelationType.START_START)
    schedule(file)
    check("ss_plus_1_workday", "B", [dt(b.getStart()), dt(b.getFinish())], ["2027-01-05T08:00", "2027-01-06T17:00"])

    file, _ = new_project()
    a = add_task(file, "A", 3)
    b = add_task(file, "B", 2)
    link(b, a, 1, RelationType.FINISH_FINISH)
    schedule(file)
    check("ff_plus_1_workday", "B", [dt(b.getStart()), dt(b.getFinish())], ["2027-01-06T08:00", "2027-01-07T17:00"])


def run_update_and_cycle_cases():
    file, _ = new_project()
    a = add_task(file, "A", 3)
    b = add_task(file, "B", 2)
    b.setStart(LocalDateTime.of(2027, 1, 20, 8, 0))
    b.setFinish(LocalDateTime.of(2027, 1, 21, 17, 0))
    link(b, a, 2)
    schedule(file)
    check("auto_task_recalculation", "late_successor_is_pulled_earlier", [dt(b.getStart()), dt(b.getFinish())], ["2027-01-11T08:00", "2027-01-12T17:00"])

    file, _ = new_project()
    a = add_task(file, "A", 3)
    b = add_task(file, "B", 2)
    b.setTaskMode(TaskMode.MANUALLY_SCHEDULED)
    b.setStart(LocalDateTime.of(2027, 1, 20, 8, 0))
    b.setFinish(LocalDateTime.of(2027, 1, 21, 17, 0))
    link(b, a, 2)
    schedule(file)
    check("manual_task_recalculation", "manual_dates_preserved", [dt(b.getStart()), dt(b.getFinish())], ["2027-01-20T08:00", "2027-01-21T17:00"])

    file, _ = new_project()
    a = add_task(file, "A", 1)
    b = add_task(file, "B", 1)
    link(b, a)
    link(a, b)
    cycle_rejected = False
    cycle_message = ""
    try:
        schedule(file)
    except Exception as exc:
        cycle_rejected = True
        cycle_message = str(exc)
    check("dependency_cycle", "scheduler_rejects_cycle", cycle_rejected, True)
    print("CYCLE_ERROR", cycle_message)


def build_integrated_project():
    file, _ = new_project(holidays=[(2027, 1, 15)])
    root = file.addTask()
    root.setName("M071 NA 15A WIFI+Power Plug")
    evt = root.addTask()
    evt.setName("EVT · 工程验证")
    reliability = add_task(evt, "可靠性试验", 3)
    closure = add_task(evt, "试产问题闭环", 2)
    link(closure, reliability, 2)
    preparation = evt.addTask()
    preparation.setName("测试准备")
    tooling = add_task(preparation, "测试工装准备", 2)
    dvt = root.addTask()
    dvt.setName("DVT · 设计验证")
    verification = add_task(dvt, "DVT 样机验证", 3)
    verification.setConstraintType(ConstraintType.START_NO_EARLIER_THAN)
    verification.setConstraintDate(LocalDateTime.of(2027, 1, 18, 8, 0))
    schedule(file)
    return file, [root, evt, reliability, closure, preparation, tooling, dvt, verification]


def run_integrated_case():
    file, tasks = build_integrated_project()
    expected_dates = {
        1: ["2027-01-04T08:00", "2027-01-20T17:00"],
        2: ["2027-01-04T08:00", "2027-01-12T17:00"],
        3: ["2027-01-04T08:00", "2027-01-06T17:00"],
        4: ["2027-01-11T08:00", "2027-01-12T17:00"],
        5: ["2027-01-04T08:00", "2027-01-05T17:00"],
        6: ["2027-01-04T08:00", "2027-01-05T17:00"],
        7: ["2027-01-18T08:00", "2027-01-20T17:00"],
        8: ["2027-01-18T08:00", "2027-01-20T17:00"],
    }
    expected_wbs = {1: "1", 2: "1.1", 3: "1.1.1", 4: "1.1.2", 5: "1.1.3", 6: "1.1.3.1", 7: "1.2", 8: "1.2.1"}
    for task in tasks:
        result = task_result(task)
        check("integrated_wbs_project", f"dates_{result['id']}", [result["start"], result["finish"]], expected_dates[result["id"]])
        check("integrated_wbs_project", f"wbs_{result['id']}", result["wbs"], expected_wbs[result["id"]])
        print("TASK", json.dumps(result, ensure_ascii=False))

    output = RESULTS / "m071-mpxj-scheduled.xml"
    UniversalProjectWriter(FileFormat.MSPDI).write(file, str(output))
    ET.parse(output)
    check("mspxdi_export", "well_formed_xml", output.exists() and output.stat().st_size > 0, True)
    ns = {"p": "http://schemas.microsoft.com/project"}
    xml_root = ET.parse(output).getroot()
    xml_tasks = xml_root.findall("p:Tasks/p:Task", ns)
    xml_task_4 = next(t for t in xml_tasks if t.findtext("p:ID", default="", namespaces=ns) == "4")
    xml_link = xml_task_4.find("p:PredecessorLink", ns)
    check("mspxdi_export", "task_4_wbs", xml_task_4.findtext("p:WBS", default="", namespaces=ns), "1.1.2")
    check("mspxdi_export", "predecessor_uid", xml_link.findtext("p:PredecessorUID", default="", namespaces=ns), "3")
    check("mspxdi_export", "fs_type_code", xml_link.findtext("p:Type", default="", namespaces=ns), "1")
    check("mspxdi_export", "two_day_link_lag", xml_link.findtext("p:LinkLag", default="", namespaces=ns), "9600")
    check("mspxdi_export", "lag_format_days", xml_link.findtext("p:LagFormat", default="", namespaces=ns), "7")

    reread = UniversalProjectReader().read(str(output))
    reread_tasks = {int(t.getID().intValue()): t for t in reread.getTasks() if t.getID() is not None}
    check("mspxdi_roundtrip", "task_4_start", dt(reread_tasks[4].getStart()), "2027-01-11T08:00")
    predecessors = list(reread_tasks[4].getPredecessors())
    check("mspxdi_roundtrip", "task_4_predecessor_count", len(predecessors), 1)
    if predecessors:
        relation = predecessors[0]
        check("mspxdi_roundtrip", "relation_type", str(relation.getType().toString()), "FS")
        check("mspxdi_roundtrip", "source_id", int(relation.getPredecessorTask().getID().intValue()), 3)
        check("mspxdi_roundtrip", "lag", str(relation.getLag().toString()), "2.0d")
    return output


def run_performance_case(task_count=1000):
    file, _ = new_project()
    previous = add_task(file, "Task 1", 1)
    for index in range(2, task_count + 1):
        current = add_task(file, f"Task {index}", 1)
        link(current, previous)
        previous = current
    started = time.perf_counter()
    schedule(file)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
    print(f"PERFORMANCE | {task_count} chained tasks | {elapsed_ms} ms")
    PERFORMANCE.update({"task_count": task_count, "scheduler_only_ms": elapsed_ms})


def main():
    run_date_cases()
    run_multi_and_chain_cases()
    run_update_and_cycle_cases()
    xml_output = run_integrated_case()
    run_performance_case()
    passed = sum(1 for item in CHECKS if item["passed"])
    failed = len(CHECKS) - passed
    payload = {
        "mpxj_version": "16.10.0",
        "jpype_version": jpype.__version__,
        "jvm_version": list(jpype.getJVMVersion()),
        "scheduler": "org.mpxj.cpm.MicrosoftScheduler",
        "native_ms_project_comparison": False,
        "passed": passed,
        "failed": failed,
        "performance": PERFORMANCE,
        "checks": CHECKS,
        "mspxdi_file": str(xml_output),
    }
    report = RESULTS / "validation-results.json"
    report.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"SUMMARY | passed={passed} | failed={failed} | report={report}")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
