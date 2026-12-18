#pragma once
#include <windows.h>
#include <string>
#include "app_container.h"
#include "job_guard.h"

struct RestrictedProcess {
  PROCESS_INFORMATION process{};
  RestrictedProcess() = default;
  RestrictedProcess(const RestrictedProcess&) = delete;
  RestrictedProcess& operator=(const RestrictedProcess&) = delete;
  ~RestrictedProcess();
  void Close();
};

// Creates the child suspended, assigns it to the Job Object, then resumes it.
// No filesystem ACLs are granted here; workspace access is intentionally absent.
HRESULT LaunchRestrictedProcess(
  const AppContainerIdentity& identity,
  JobGuard& job,
  const std::wstring& application,
  const std::wstring& commandLine,
  const std::wstring& workingDirectory,
  RestrictedProcess& result);
