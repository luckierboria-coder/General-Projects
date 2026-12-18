#pragma once
#include <windows.h>
class JobGuard {
public:
  JobGuard() = default;
  JobGuard(const JobGuard&) = delete;
  JobGuard& operator=(const JobGuard&) = delete;
  ~JobGuard();
  HRESULT Create();
  HRESULT Assign(HANDLE process);
  HRESULT Terminate(UINT exitCode = 1);
  HANDLE Get() const noexcept { return handle_; }
private:
  HANDLE handle_ = nullptr;
};
