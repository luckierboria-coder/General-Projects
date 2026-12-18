#include "job_guard.h"
JobGuard::~JobGuard() { if (handle_) CloseHandle(handle_); }
HRESULT JobGuard::Create() {
  if (handle_) return HRESULT_FROM_WIN32(ERROR_ALREADY_EXISTS);
  HANDLE job = CreateJobObjectW(nullptr, nullptr);
  if (!job) return HRESULT_FROM_WIN32(GetLastError());
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags =
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION;
  if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) {
    const DWORD error = GetLastError(); CloseHandle(job); return HRESULT_FROM_WIN32(error);
  }
  handle_ = job; return S_OK;
}
