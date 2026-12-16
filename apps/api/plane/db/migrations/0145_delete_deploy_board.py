# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""下架发布板：个人版本地部署，公开分享链接没有意义，DeployBoard / ProjectDeployBoard 一并删除。"""

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("db", "0144_delete_device_push"),
    ]

    operations = [
        migrations.DeleteModel(
            name="DeployBoard",
        ),
        migrations.DeleteModel(
            name="ProjectDeployBoard",
        ),
    ]