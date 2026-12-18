#include <windows.h>
#include <sddl.h>
#include <iostream>
#include <string>
#include "app_container.h"
#include "job_guard.h"
#include "restricted_process.h"
static int Fail(const wchar_t* stage, HRESULT hr) {
  std::wcerr << L"{\"ok\":false,\"stage\":\"" << stage
    << L"\",\"hresult\":" << static_cast<unsigned long>(hr) << L"}\n";
  return 1;
}
int wmain(int argc, wchar_t** argv) {
  if (argc != 2 || std::wstring(argv[1]) != L"--self-test") {
    std::wcerr << L"PIC2 Windows Process Broker prototype. Use --self-test.\n"; return 2;
  }
  AppContainerIdentity identity;
  HRESULT hr = CreateOrOpenAppContainer(L"PIC2.LocalAgent.Broker", identity);
  if (FAILED(hr)) return Fail(L"appcontainer", hr);
  JobGuard job;
  hr = job.Create();
  if (FAILED(hr)) return Fail(L"job_object", hr);
  LPWSTR sidText = nullptr;
  if (!ConvertSidToStringSidW(identity.sid, &sidText))
    return Fail(L"sid_format", HRESULT_FROM_WIN32(GetLastError()));
  wchar_t systemRoot[32768]{};
  const DWORD rootLength = GetEnvironmentVariableW(L"SystemRoot", systemRoot,
    static_cast<DWORD>(sizeof(systemRoot) / sizeof(systemRoot[0])));
  if (rootLength == 0 || rootLength >= (sizeof(systemRoot) / sizeof(systemRoot[0]))) {
    LocalFree(sidText);
    return Fail(L"system_root", HRESULT_FROM_WIN32(GetLastError()));
  }

  const std::wstring system32 = std::wstring(systemRoot, rootLength) + L"\\System32";
  const std::wstring cmd = system32 + L"\\cmd.exe";
  JobGuard processJob;
  hr = processJob.Create();
  if (FAILED(hr)) { LocalFree(sidText); return Fail(L"process_job", hr); }

  SetEnvironmentVariableW(L"PIC2_BROKER_TEST_SECRET", L"must-not-inherit");
  RestrictedProcess child;
  hr = LaunchRestrictedProcess(identity, processJob, cmd,
    L"cmd.exe /d /c if defined PIC2_BROKER_TEST_SECRET (exit /b 42) else (exit /b 0)",
    system32, child);
  SetEnvironmentVariableW(L"PIC2_BROKER_TEST_SECRET", nullptr);
  if (FAILED(hr)) { LocalFree(sidText); return Fail(L"restricted_launch", hr); }

  const DWORD waitResult = WaitForSingleObject(child.process.hProcess, 15000);
  DWORD exitCode = 0xFFFFFFFF;
  if (waitResult != WAIT_OBJECT_0 || !GetExitCodeProcess(child.process.hProcess, &exitCode) || exitCode != 0) {
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"restricted_process_validation", HRESULT_FROM_WIN32(ERROR_PROCESS_ABORTED));
  }

  std::wcout << L"{\\\"ok\\\":true,\\\"appContainer\\\":\\\"" << identity.name
    << L"\\\",\\\"sid\\\":\\\"" << sidText
    << L"\\\",\\\"jobObject\\\":true,\\\"killOnJobClose\\\":true,"
    << L"\\\"restrictedProcessLaunch\\\":true,\\\"parentEnvironmentNotInherited\\\":true}\\n";
  LocalFree(sidText); return 0;
}
