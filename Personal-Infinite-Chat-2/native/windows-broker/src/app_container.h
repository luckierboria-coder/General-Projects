#pragma once
#include <windows.h>
#include <string>
struct AppContainerIdentity {
  PSID sid = nullptr;
  std::wstring name;
  AppContainerIdentity() = default;
  AppContainerIdentity(const AppContainerIdentity&) = delete;
  AppContainerIdentity& operator=(const AppContainerIdentity&) = delete;
  AppContainerIdentity(AppContainerIdentity&& other) noexcept;
  AppContainerIdentity& operator=(AppContainerIdentity&& other) noexcept;
  ~AppContainerIdentity();
};
HRESULT CreateOrOpenAppContainer(const std::wstring& name, AppContainerIdentity& result);
