#include "restricted_process.h"
#include <vector>
#include <string>
#include <algorithm>

RestrictedProcess::~RestrictedProcess() { Close(); }
void RestrictedProcess::Close() {
  if (process.hThread) { CloseHandle(process.hThread); process.hThread = nullptr; }
  if (process.hProcess) { CloseHandle(process.hProcess); process.hProcess = nullptr; }
  process.dwProcessId = 0; process.dwThreadId = 0;
}

HRESULT LaunchRestrictedProcess(
  const AppContainerIdentity& identity,
  JobGuard& job,
  const std::wstring& application,
  const std::wstring& commandLine,
  const std::wstring& workingDirectory,
  RestrictedProcess& result) {
  if (!identity.sid || !job.Get() || application.empty() || commandLine.empty() ||
      workingDirectory.empty() || result.process.hProcess) return E_INVALIDARG;

  SIZE_T attributeBytes = 0;
  InitializeProcThreadAttributeList(nullptr, 1, 0, &attributeBytes);
  if (GetLastError() != ERROR_INSUFFICIENT_BUFFER) return HRESULT_FROM_WIN32(GetLastError());

  std::vector<unsigned char> attributeStorage(attributeBytes);
  auto* attributes = reinterpret_cast<PPROC_THREAD_ATTRIBUTE_LIST>(attributeStorage.data());
  if (!InitializeProcThreadAttributeList(attributes, 1, 0, &attributeBytes))
    return HRESULT_FROM_WIN32(GetLastError());

  SECURITY_CAPABILITIES security{};
  security.AppContainerSid = identity.sid;
  security.CapabilityCount = 0;
  security.Capabilities = nullptr;

  wchar_t systemRoot[32768]{};
  const DWORD rootLength = GetEnvironmentVariableW(L"SystemRoot", systemRoot, static_cast<DWORD>(sizeof(systemRoot) / sizeof(systemRoot[0])));
  if (rootLength == 0 || rootLength >= (sizeof(systemRoot) / sizeof(systemRoot[0]))) {
    DeleteProcThreadAttributeList(attributes);
    return HRESULT_FROM_WIN32(GetLastError());
  }
  // Preserve the per-drive current-directory pseudo-variable in the custom
  // environment block. Without it CreateProcessW can fail with Win32 error 203.
  if (workingDirectory.size() < 3 || workingDirectory[1] != L':') {
    DeleteProcThreadAttributeList(attributes);
    return E_INVALIDARG;
  }
  std::vector<std::wstring> environmentEntries{
    L"=" + workingDirectory.substr(0, 2) + L"=" + workingDirectory,
    L"WINDIR=" + std::wstring(systemRoot, rootLength),
    L"SystemRoot=" + std::wstring(systemRoot, rootLength)
  };
  std::sort(environmentEntries.begin(), environmentEntries.end(),
    [](const std::wstring& left, const std::wstring& right) {
      return _wcsicmp(left.c_str(), right.c_str()) < 0;
    });
  std::vector<wchar_t> minimalEnvironment;
  for (const auto& entry : environmentEntries) {
    minimalEnvironment.insert(minimalEnvironment.end(), entry.begin(), entry.end());
    minimalEnvironment.push_back(L'\0');
  }
  minimalEnvironment.push_back(L'\0');

  HRESULT resultHr = S_OK;
  if (!UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES,
      &security, sizeof(security), nullptr, nullptr)) {
    resultHr = HRESULT_FROM_WIN32(GetLastError());
  } else {
    STARTUPINFOEXW startup{};
    startup.StartupInfo.cb = sizeof(startup);
    startup.lpAttributeList = attributes;
    PROCESS_INFORMATION created{};
    std::vector<wchar_t> mutableCommand(commandLine.begin(), commandLine.end());
    mutableCommand.push_back(L'\0');

    const BOOL ok = CreateProcessW(
      application.c_str(), mutableCommand.data(), nullptr, nullptr, FALSE,
      EXTENDED_STARTUPINFO_PRESENT | CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT,
      minimalEnvironment.data(), workingDirectory.c_str(), &startup.StartupInfo, &created);

    if (!ok) {
      resultHr = HRESULT_FROM_WIN32(GetLastError());
    } else {
      resultHr = job.Assign(created.hProcess);
      if (SUCCEEDED(resultHr) && ResumeThread(created.hThread) == static_cast<DWORD>(-1))
        resultHr = HRESULT_FROM_WIN32(GetLastError());

      if (FAILED(resultHr)) {
        TerminateProcess(created.hProcess, 1);
        WaitForSingleObject(created.hProcess, 5000);
        CloseHandle(created.hThread);
        CloseHandle(created.hProcess);
      } else {
        result.process = created;
      }
    }
  }
  DeleteProcThreadAttributeList(attributes);
  return resultHr;
}
