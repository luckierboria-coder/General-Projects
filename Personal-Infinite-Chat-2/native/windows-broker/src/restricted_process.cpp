#include "restricted_process.h"
#include <vector>
#include <string>
#include <algorithm>
#include <sddl.h>
#include <objbase.h>
#include <userenv.h>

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
  // AppContainer process creation requires its redirected LOCALAPPDATA and
  // TEMP/TMP locations in the explicit child environment. Obtain the path from
  // Windows; never synthesize the Packages\<SID> path.
  LPWSTR sidText = nullptr;
  HRESULT profileHr = S_OK;
  if (!ConvertSidToStringSidW(identity.sid, &sidText)) {
    DeleteProcThreadAttributeList(attributes);
    return HRESULT_FROM_WIN32(GetLastError());
  }
  PWSTR appContainerFolder = nullptr;
  profileHr = GetAppContainerFolderPath(sidText, &appContainerFolder);
  LocalFree(sidText);
  if (FAILED(profileHr) || !appContainerFolder || !*appContainerFolder) {
    if (appContainerFolder) CoTaskMemFree(appContainerFolder);
    DeleteProcThreadAttributeList(attributes);
    return FAILED(profileHr) ? profileHr : E_UNEXPECTED;
  }

  if (workingDirectory.size() < 3 || workingDirectory[1] != L':') {
    CoTaskMemFree(appContainerFolder);
    DeleteProcThreadAttributeList(attributes);
    return E_INVALIDARG;
  }
  const std::wstring appDataPath(appContainerFolder);
  CoTaskMemFree(appContainerFolder);
  const std::wstring tempPath = appDataPath + L"\\Temp";
  if (!CreateDirectoryW(tempPath.c_str(), nullptr) && GetLastError() != ERROR_ALREADY_EXISTS) {
    DeleteProcThreadAttributeList(attributes);
    return HRESULT_FROM_WIN32(GetLastError());
  }

  std::vector<std::wstring> environmentEntries{
    L"=" + workingDirectory.substr(0, 2) + L"=" + workingDirectory,
    L"ComSpec=" + std::wstring(systemRoot, rootLength) + L"\\System32\\cmd.exe",
    L"LOCALAPPDATA=" + appDataPath,
    L"OS=Windows_NT",
    L"PATH=" + std::wstring(systemRoot, rootLength) + L"\\System32",
    L"SystemDrive=" + workingDirectory.substr(0, 2),
    L"SystemRoot=" + std::wstring(systemRoot, rootLength),
    L"TEMP=" + tempPath,
    L"TMP=" + tempPath,
    L"WINDIR=" + std::wstring(systemRoot, rootLength)
  };
  // Keep only non-secret processor metadata from the parent environment.
  LPWCH parentEnvironment = GetEnvironmentStringsW();
  if (parentEnvironment) {
    for (const wchar_t* entry = parentEnvironment; *entry;) {
      std::wstring value(entry);
      entry += value.size() + 1;
      if (value.empty() || value[0] == L'=') continue;
      const auto separator = value.find(L'=');
      if (separator == std::wstring::npos) continue;
      const std::wstring name = value.substr(0, separator);
      if (_wcsicmp(name.c_str(), L"PROCESSOR_ARCHITECTURE") == 0 ||
          _wcsicmp(name.c_str(), L"NUMBER_OF_PROCESSORS") == 0) {
        environmentEntries.push_back(value);
      }
    }
    FreeEnvironmentStringsW(parentEnvironment);
  }
  std::sort(environmentEntries.begin(), environmentEntries.end(),
    [](const std::wstring& left, const std::wstring& right) {
      const bool leftDrive = !left.empty() && left[0] == L'=';
      const bool rightDrive = !right.empty() && right[0] == L'=';
      if (leftDrive != rightDrive) return leftDrive;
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
