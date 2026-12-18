#include <windows.h>
#include <sddl.h>
#include <iostream>
#include <string>
#include "app_container.h"
#include "job_guard.h"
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
  std::wcout << L"{\"ok\":true,\"appContainer\":\"" << identity.name
    << L"\",\"sid\":\"" << sidText
    << L"\",\"jobObject\":true,\"killOnJobClose\":true,\"processLaunch\":false}\n";
  LocalFree(sidText); return 0;
}
