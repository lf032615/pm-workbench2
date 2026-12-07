# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""
Single-user local build — integration adapter framework (plan P2.5.1).

A connector is only listed/exposed once it implements this interface and is
registered in ``REGISTRY``. Secrets are stored server-side only and are never
serialized back to the client.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict, List


class IntegrationAdapter(ABC):
    """Contract every external connector must satisfy to be listed."""

    slug: str = ""
    title: str = ""
    description: str = ""
    # Optional short text shown when the connector cannot be installed on
    # localhost (e.g. needs a public HTTPS callback).
    local_note: str = ""

    @abstractmethod
    def configure(self, credentials: Dict[str, Any]) -> Dict[str, Any]:
        """Validate and persist connection credentials (server-side only)."""

    @abstractmethod
    def get_status(self) -> Dict[str, Any]:
        """Return {configured: bool, operational: bool, detail: str}."""

    @abstractmethod
    def test(self) -> Dict[str, Any]:
        """Perform a live round-trip against the provider."""

    @abstractmethod
    def disable(self) -> None:
        """Drop stored credentials and disable the connector."""


class Registry:
    def __init__(self) -> None:
        self._adapters: Dict[str, IntegrationAdapter] = {}

    def register(self, adapter: IntegrationAdapter) -> None:
        self._adapters[adapter.slug] = adapter

    def all(self) -> List[IntegrationAdapter]:
        return list(self._adapters.values())

    def get(self, slug: str) -> IntegrationAdapter:
        return self._adapters[slug]

    def is_registered(self, slug: str) -> bool:
        return slug in self._adapters


REGISTRY = Registry()
