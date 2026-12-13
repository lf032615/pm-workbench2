# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python import
import os
from typing import List, Dict, Tuple

# Third party import
from openai import OpenAI
import requests

from rest_framework import status
from rest_framework.response import Response

# Module import
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import ProjectLiteSerializer, WorkspaceLiteSerializer
from plane.db.models import Project, Workspace
from plane.license.utils.instance_value import get_configuration_value
from plane.utils.exception_logger import log_exception

from ..base import BaseAPIView


class LLMProvider:
    """Base class for LLM provider configurations"""

    name: str = ""
    models: List[str] = []
    default_model: str = ""

    @classmethod
    def get_config(cls) -> Dict[str, str | List[str]]:
        return {
            "name": cls.name,
            "models": cls.models,
            "default_model": cls.default_model,
        }


class OpenAIProvider(LLMProvider):
    name = "OpenAI"
    models = ["gpt-3.5-turbo", "gpt-4o-mini", "gpt-4o", "o1-mini", "o1-preview"]
    default_model = "gpt-4o-mini"


# Single-user local build (plan P2.5.2): only OpenAI — or any
# OpenAI-compatible endpoint via LLM_BASE_URL — is supported. Anthropic and
# Gemini have no native adapter here; configuring them fails fast with an
# explicit "not supported" error instead of silently hitting the OpenAI
# client and returning a misleading failure.
SUPPORTED_PROVIDERS = {
    "openai": OpenAIProvider,
}


def get_llm_config() -> Tuple[str | None, str | None, str | None, str | None]:
    """
    Helper to get LLM configuration values, returns:
        - api_key, model, provider, base_url

    Every branch must return a 4-tuple: callers unpack four values, and the
    three-value returns here used to raise "not enough values to unpack" ->
    every AI request answered 500 even with a key configured.
    """
    api_key, provider_key, model, base_url = get_configuration_value(
        [
            {
                "key": "LLM_API_KEY",
                "default": os.environ.get("LLM_API_KEY", None),
            },
            {
                "key": "LLM_PROVIDER",
                "default": os.environ.get("LLM_PROVIDER", "openai"),
            },
            {
                "key": "LLM_MODEL",
                "default": os.environ.get("LLM_MODEL", None),
            },
            {
                "key": "LLM_BASE_URL",
                "default": os.environ.get("LLM_BASE_URL", None),
            },
        ]
    )

    provider = SUPPORTED_PROVIDERS.get((provider_key or "openai").lower())
    if not provider:
        log_exception(ValueError(f"Unsupported provider: {provider_key}"))
        return None, None, None, None

    if not api_key:
        log_exception(ValueError(f"Missing API key for provider: {provider.name}"))
        return None, None, None, None

    # If no model specified, use provider's default
    if not model:
        model = provider.default_model

    # A custom base_url means an OpenAI-compatible endpoint (DeepSeek, Kimi,
    # Qwen, Ollama, ...): its model names are not in the OpenAI list, so accept
    # whatever was configured instead of failing the whitelist check.
    if not base_url and model not in provider.models:
        log_exception(
            ValueError(
                f"Model {model} not supported by {provider.name}. Supported models: {', '.join(provider.models)}"
            )
        )
        return None, None, None, None

    return api_key, model, provider_key, base_url


def get_llm_response(task, prompt, api_key: str, model: str, provider: str, base_url: str | None = None) -> Tuple[str | None, str | None]:
    """Helper to get LLM completion response.

    OpenAI-compatible endpoints are targeted via LLM_BASE_URL; when unset the
    OpenAI default endpoint is used. Failures map to readable messages so the
    caller can surface them without leaking internals.
    """
    final_text = task + "\n" + prompt
    try:
        client = OpenAI(api_key=api_key, base_url=base_url or None, timeout=60)
        chat_completion = client.chat.completions.create(
            model=model, messages=[{"role": "user", "content": final_text}]
        )
        text = chat_completion.choices[0].message.content
        return text, None
    except Exception as e:
        log_exception(e)
        error_type = e.__class__.__name__
        if error_type == "AuthenticationError":
            return None, f"Invalid API key for {provider}"
        elif error_type == "RateLimitError":
            return None, f"Rate limit exceeded for {provider}"
        elif error_type == "APIConnectionError":
            return None, f"Could not reach the AI provider endpoint ({base_url or 'default OpenAI endpoint'})"
        else:
            return None, f"Error occurred while generating response from {provider}"


class GPTIntegrationEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        api_key, model, provider, base_url = get_llm_config()

        if not api_key or not model or not provider:
            # Structured "AI is not configured" — local features keep working.
            return Response(
                {
                    "error": "AI is not configured on this instance. Set LLM_API_KEY (and optionally LLM_MODEL, LLM_BASE_URL) to enable it.",
                    "code": "AI_NOT_CONFIGURED",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        task = request.data.get("task", False)
        if not task:
            return Response({"error": "Task is required"}, status=status.HTTP_400_BAD_REQUEST)

        text, error = get_llm_response(task, request.data.get("prompt", False), api_key, model, provider, base_url)
        if not text and error:
            return Response(
                {"error": error, "code": "AI_REQUEST_FAILED"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        workspace = Workspace.objects.get(slug=slug)
        project = Project.objects.get(pk=project_id)

        return Response(
            {
                "response": text,
                "response_html": text.replace("\n", "<br/>"),
                "project_detail": ProjectLiteSerializer(project).data,
                "workspace_detail": WorkspaceLiteSerializer(workspace).data,
            },
            status=status.HTTP_200_OK,
        )


class WorkspaceGPTIntegrationEndpoint(BaseAPIView):
    @allow_permission(allowed_roles=[ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        api_key, model, provider, base_url = get_llm_config()

        if not api_key or not model or not provider:
            return Response(
                {
                    "error": "AI is not configured on this instance. Set LLM_API_KEY (and optionally LLM_MODEL, LLM_BASE_URL) to enable it.",
                    "code": "AI_NOT_CONFIGURED",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        task = request.data.get("task", False)
        if not task:
            return Response({"error": "Task is required"}, status=status.HTTP_400_BAD_REQUEST)

        text, error = get_llm_response(task, request.data.get("prompt", False), api_key, model, provider, base_url)
        if not text and error:
            return Response(
                {"error": error, "code": "AI_REQUEST_FAILED"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            {
                "response": text,
                "response_html": text.replace("\n", "<br/>"),
            },
            status=status.HTTP_200_OK,
        )


class WorkspaceEditorAIEndpoint(BaseAPIView):
    """Editor AI action for the pages/wiki editor (the web client's
    `performEditorTask` posts to /api/workspaces/<slug>/rephrase-grammar/).

    Payload: {task, text_input, casual_score?, formal_score?}
    Response: {response}

    Separate from the work-item assistant because the prompt shape differs:
    the editor sends the user's selected text and expects the rewritten text
    back, not a description generated from a title.
    """

    INSTRUCTION = (
        "You are an AI writing assistant inside a project-management tool. "
        "Apply the user's request to the selected text and reply with the result only: "
        "no preamble, no quotes, no explanation. Keep the original language."
    )

    @allow_permission(allowed_roles=[ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        api_key, model, provider, base_url = get_llm_config()

        if not api_key or not model or not provider:
            return Response(
                {
                    "error": "AI is not configured on this instance. Set LLM_API_KEY (and optionally LLM_MODEL, LLM_BASE_URL) to enable it.",
                    "code": "AI_NOT_CONFIGURED",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        text_input = (request.data.get("text_input") or "").strip()
        if not text_input:
            return Response({"error": "text_input is required"}, status=status.HTTP_400_BAD_REQUEST)

        task = request.data.get("task") or "ASK_ANYTHING"
        casual_score = request.data.get("casual_score")
        formal_score = request.data.get("formal_score")

        tone = ""
        try:
            if formal_score is not None and casual_score is not None and int(formal_score) > int(casual_score):
                tone = "Use a formal, professional tone."
            elif formal_score is not None and casual_score is not None and int(casual_score) > int(formal_score):
                tone = "Use a casual, conversational tone."
        except (TypeError, ValueError):
            tone = ""

        prompt = "\n".join(part for part in (task, tone, text_input) if part)

        text, error = get_llm_response(self.INSTRUCTION, prompt, api_key, model, provider, base_url)
        if not text and error:
            return Response(
                {"error": error, "code": "AI_REQUEST_FAILED"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response({"response": text}, status=status.HTTP_200_OK)


class UnsplashEndpoint(BaseAPIView):
    def get(self, request):
        (UNSPLASH_ACCESS_KEY,) = get_configuration_value(
            [
                {
                    "key": "UNSPLASH_ACCESS_KEY",
                    "default": os.environ.get("UNSPLASH_ACCESS_KEY"),
                }
            ]
        )
        # Check unsplash access key
        if not UNSPLASH_ACCESS_KEY:
            return Response([], status=status.HTTP_200_OK)

        # Query parameters
        query = request.GET.get("query") or ""
        page = request.GET.get("page", 1)
        per_page = request.GET.get("per_page", 20)

        # query / 分页参数都要编码，`page=$1` 这种字面量以前会被 Unsplash 当成非法页码。
        params = {
            "client_id": UNSPLASH_ACCESS_KEY,
            "page": page,
            "per_page": per_page,
        }
        if query:
            params["query"] = query
            endpoint = "https://api.unsplash.com/search/photos/"
        else:
            endpoint = "https://api.unsplash.com/photos/"

        headers = {"Content-Type": "application/json"}

        try:
            resp = requests.get(endpoint, params=params, headers=headers, timeout=10)
        except requests.RequestException:
            return Response({"error": "Unsplash 暂时不可用"}, status=status.HTTP_502_BAD_GATEWAY)
        return Response(resp.json(), status=resp.status_code)
