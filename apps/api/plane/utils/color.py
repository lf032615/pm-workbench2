# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import random
import re
import string

# `#RRGGBB` only; shared by project labels, page labels and project templates.
HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


def get_random_color():
    """
    Get a random color in hex format
    """
    return "#" + "".join(random.choices(string.hexdigits, k=6))
