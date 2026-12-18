#pragma once
#include <windows.h>
class JobGuard {
public:
  JobGuard() = default;
  JobGuard(const JobGuard&) = delete;
  JobGuard& operator=(const JobGuard&) = delete;
  ~JobGuard();
  HRESULT Create();
private:
  HANDLE handle_ = nullptr;
};
