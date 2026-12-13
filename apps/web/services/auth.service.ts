/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// types
import { API_BASE_URL } from "@plane/constants";
import type { ICsrfTokenData, IEmailCheckData, IEmailCheckResponse, IUser } from "@plane/types";
// helpers
// services
import { APIService } from "@/services/api.service";

export class AuthService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async requestCSRFToken(): Promise<ICsrfTokenData> {
    return this.get("/auth/get-csrf-token/")
      .then((response) => response.data)
      .catch((error) => {
        throw error;
      });
  }

  emailCheck = async (data: IEmailCheckData): Promise<IEmailCheckResponse> =>
    this.post("/auth/email-check/", data, { headers: {} })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });

  // 单用户本地版的后端没有 forgot-password / set-password 端点（见
  // apps/api/plane/authentication/urls.py），但注册、找回密码等遗留页面还在引用。
  // 这里保留同名方法只为让调用方通过类型检查，并在真正点到按钮时给出明确提示，
  // 而不是抛 "不是函数" 让页面白屏。
  sendResetPasswordLink = async (_data: { email: string }): Promise<void> => {
    throw { error: "当前为单用户本地版，未启用邮件找回密码。请用管理员账号登录后在设置里修改密码。" };
  };

  setPassword = async (_csrfToken: string, _data: { password: string }): Promise<IUser> => {
    throw { error: "当前为单用户本地版，未启用设置密码接口。" };
  };

  
  
  
  async signOut(baseUrl: string): Promise<any> {
    const data = await this.requestCSRFToken();
    const csrfToken = data?.csrf_token;

    if (!csrfToken) throw Error("CSRF token not found");

    const form = document.createElement("form");
    const element1 = document.createElement("input");

    form.method = "POST";
    form.action = `${baseUrl}/auth/sign-out/`;

    element1.value = csrfToken;
    element1.name = "csrfmiddlewaretoken";
    element1.type = "hidden";
    form.appendChild(element1);

    document.body.appendChild(form);

    form.submit();
  }
}
