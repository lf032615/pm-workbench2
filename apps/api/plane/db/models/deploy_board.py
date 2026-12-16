# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# 发布板（DeployBoard）已下架：个人版没有对外公开链接。
# 这里只保留 get_anchor：历史迁移 0067 的 AddField default 引用了
# ``plane.db.models.deploy_board.get_anchor``，删掉会让全新数据库的迁移回放失败。
from uuid import uuid4


def get_anchor():
    return uuid4().hex