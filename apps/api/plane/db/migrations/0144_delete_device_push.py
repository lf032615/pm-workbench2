# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""下架设备推送：个人版没有移动端/桌面端推送通道，Device 与 DeviceSession 从未被接口或页面使用。"""

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("db", "0143_plan_batch_scope"),
    ]

    operations = [
        migrations.DeleteModel(
            name="DeviceSession",
        ),
        migrations.DeleteModel(
            name="Device",
        ),
    ]