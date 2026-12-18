#include <windows.h>
#include <sddl.h>
#include <iostream>
#include <string>
#include <vector>
#include "app_container.h"
#include "job_guard.h"
#include "restricted_process.h"
static int Fail(const wchar_t* stage, HRESULT hr) {
  std::wcerr << L"{\"ok\":false,\"stage\":\"" << stage
    << L"\",\"hresult\":" << static_cast<unsigned long>(hr) << L"}\n";
  return 1;
}
int wmain(int argc, wchar_t** argv) {
  if (argc == 2 && std::wstring(argv[1]) == L"--probe-child") {
    wchar_t secret[2]{};
    const bool secretMissing = GetEnvironmentVariableW(L"PIC2_BROKER_TEST_SECRET", secret, 2) == 0 &&
      GetLastError() == ERROR_ENVVAR_NOT_FOUND;
    Sleep(3000);
    return secretMissing ? 0 : 42;
  }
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
  wchar_t modulePath[32768]{};
  const DWORD moduleLength = GetModuleFileNameW(nullptr, modulePath,
    static_cast<DWORD>(sizeof(modulePath) / sizeof(modulePath[0])));
  if (moduleLength == 0 || moduleLength >= (sizeof(modulePath) / sizeof(modulePath[0]))) {
    LocalFree(sidText);
    return Fail(L"module_path", HRESULT_FROM_WIN32(GetLastError()));
  }
  const std::wstring brokerExe(modulePath, moduleLength);
  const std::wstring probeCommand = L"\"" + brokerExe + L"\" --probe-child";
  JobGuard processJob;
  hr = processJob.Create();
  if (FAILED(hr)) { LocalFree(sidText); return Fail(L"process_job", hr); }

  SetEnvironmentVariableW(L"PIC2_BROKER_TEST_SECRET", L"must-not-inherit");
  RestrictedProcess child;
  hr = LaunchRestrictedProcess(identity, processJob, brokerExe,
    probeCommand, brokerExe.substr(0, brokerExe.find_last_of(L"\\/")), child);
  SetEnvironmentVariableW(L"PIC2_BROKER_TEST_SECRET", nullptr);
  if (FAILED(hr)) { LocalFree(sidText); return Fail(L"restricted_launch", hr); }

  // Verify the actual child token and Job membership; a successful CreateProcess
  // return alone is not evidence that the requested security context was applied.
  HANDLE childToken = nullptr;
  if (!OpenProcessToken(child.process.hProcess, TOKEN_QUERY, &childToken)) {
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"open_child_token", HRESULT_FROM_WIN32(GetLastError()));
  }
  // Establish that the handle is a queryable process token before asking
  // for AppContainer-specific classes. This separates token-handle/API issues
  // from a valid token that simply is not an AppContainer token.
  DWORD userBytes = 0;
  GetTokenInformation(childToken, TokenUser, nullptr, 0, &userBytes);
  if (GetLastError() != ERROR_INSUFFICIENT_BUFFER || userBytes == 0) {
    const HRESULT tokenHr = HRESULT_FROM_WIN32(GetLastError());
    CloseHandle(childToken);
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"child_token_user_size", tokenHr);
  }
  std::vector<unsigned char> userBuffer(userBytes);
  if (!GetTokenInformation(childToken, TokenUser, userBuffer.data(), userBytes, &userBytes)) {
    const HRESULT tokenHr = HRESULT_FROM_WIN32(GetLastError());
    CloseHandle(childToken);
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"child_token_user", tokenHr);
  }

  DWORD isAppContainer = 0;
  if (!GetTokenInformation(childToken, TokenIsAppContainer, &isAppContainer,
      sizeof(isAppContainer), nullptr)) {
    const HRESULT tokenHr = HRESULT_FROM_WIN32(GetLastError());
    CloseHandle(childToken);
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"query_child_appcontainer", tokenHr);
  }
  if (isAppContainer != 1) {
    CloseHandle(childToken);
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"child_token_is_not_appcontainer", E_ACCESSDENIED);
  }
  DWORD sidBytes = 0;
  GetTokenInformation(childToken, TokenAppContainerSid, nullptr, 0, &sidBytes);
  if (GetLastError() != ERROR_INSUFFICIENT_BUFFER || sidBytes == 0) {
    const HRESULT tokenHr = HRESULT_FROM_WIN32(GetLastError());
    CloseHandle(childToken);
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"child_appcontainer_sid_size", tokenHr);
  }
  std::vector<unsigned char> sidBuffer(sidBytes);
  if (!GetTokenInformation(childToken, TokenAppContainerSid, sidBuffer.data(),
      sidBytes, &sidBytes)) {
    const HRESULT tokenHr = HRESULT_FROM_WIN32(GetLastError());
    CloseHandle(childToken);
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"child_appcontainer_sid", tokenHr);
  }
  const auto* appContainerInfo =
    reinterpret_cast<const TOKEN_APPCONTAINER_INFORMATION*>(sidBuffer.data());
  const BOOL sidMatches = appContainerInfo->TokenAppContainer &&
    EqualSid(appContainerInfo->TokenAppContainer, identity.sid);
  CloseHandle(childToken);
  if (!sidMatches) {
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"child_appcontainer_sid_mismatch", E_ACCESSDENIED);
  }
  BOOL isInJob = FALSE;
  if (!IsProcessInJob(child.process.hProcess, processJob.Get(), &isInJob) || !isInJob) {
    const HRESULT jobHr = HRESULT_FROM_WIN32(GetLastError());
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"child_not_in_job", FAILED(jobHr) ? jobHr : E_ACCESSDENIED);
  }

  const DWORD waitResult = WaitForSingleObject(child.process.hProcess, 15000);
  DWORD exitCode = 0xFFFFFFFF;
  if (waitResult != WAIT_OBJECT_0 || !GetExitCodeProcess(child.process.hProcess, &exitCode) || exitCode != 0) {
    processJob.Terminate(1);
    LocalFree(sidText);
    return Fail(L"restricted_process_validation", HRESULT_FROM_WIN32(ERROR_PROCESS_ABORTED));
  }

  std::wcout << L"{\"ok\":true,\"appContainer\":\"" << identity.name
    << L"\",\"sid\":\"" << sidText
    << L"\",\"jobObject\":true,\"killOnJobClose\":true,"
    << L"\"restrictedProcessLaunch\":true,\"childTokenVerified\":true,\"jobMembershipVerified\":true,\"parentEnvironmentNotInherited\":true}\n";
  LocalFree(sidText); return 0;
}
