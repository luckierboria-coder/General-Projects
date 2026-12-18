#include "app_container.h"
#include <userenv.h>
#include <utility>
AppContainerIdentity::AppContainerIdentity(AppContainerIdentity&& other) noexcept
  : sid(other.sid), name(std::move(other.name)) { other.sid = nullptr; }
AppContainerIdentity& AppContainerIdentity::operator=(AppContainerIdentity&& other) noexcept {
  if (this != &other) {
    if (sid) FreeSid(sid);
    sid = other.sid; name = std::move(other.name); other.sid = nullptr;
  }
  return *this;
}
AppContainerIdentity::~AppContainerIdentity() { if (sid) FreeSid(sid); }
HRESULT CreateOrOpenAppContainer(const std::wstring& name, AppContainerIdentity& result) {
  if (name.empty() || name.size() > 64) return E_INVALIDARG;
  PSID sid = nullptr;
  HRESULT hr = CreateAppContainerProfile(name.c_str(), L"PIC2 Local Agent",
    L"Isolated execution identity for PIC2", nullptr, 0, &sid);
  if (hr == HRESULT_FROM_WIN32(ERROR_ALREADY_EXISTS))
    hr = DeriveAppContainerSidFromAppContainerName(name.c_str(), &sid);
  if (FAILED(hr)) return hr;
  result.sid = sid; result.name = name;
  return S_OK;
}
