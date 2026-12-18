#include "ipc_protocol.h"
#include <windows.h>
#include <limits>

namespace pic2::ipc {
bool IsValidUtf8(std::string_view value) noexcept {
  if (value.empty() || value.size() > static_cast<std::size_t>(std::numeric_limits<int>::max()))
    return false;
  return MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(),
      static_cast<int>(value.size()), nullptr, 0) > 0;
}

bool EncodeFrame(std::string_view payload, std::vector<std::uint8_t>& frame,
                 std::string& error) {
  frame.clear();
  if (payload.empty()) { error = "empty_payload"; return false; }
  if (payload.size() > kMaxFrameBytes) { error = "frame_too_large"; return false; }
  if (!IsValidUtf8(payload)) { error = "invalid_utf8"; return false; }

  const auto length = static_cast<std::uint32_t>(payload.size());
  frame.reserve(sizeof(length) + payload.size());
  frame.push_back(static_cast<std::uint8_t>(length & 0xff));
  frame.push_back(static_cast<std::uint8_t>((length >> 8) & 0xff));
  frame.push_back(static_cast<std::uint8_t>((length >> 16) & 0xff));
  frame.push_back(static_cast<std::uint8_t>((length >> 24) & 0xff));
  frame.insert(frame.end(), payload.begin(), payload.end());
  error.clear();
  return true;
}

bool DecodeFrame(const std::vector<std::uint8_t>& frame, std::string& payload,
                 std::string& error) {
  payload.clear();
  if (frame.size() < 4) { error = "truncated_header"; return false; }
  const std::uint32_t length =
      static_cast<std::uint32_t>(frame[0]) |
      (static_cast<std::uint32_t>(frame[1]) << 8) |
      (static_cast<std::uint32_t>(frame[2]) << 16) |
      (static_cast<std::uint32_t>(frame[3]) << 24);
  if (length == 0) { error = "empty_payload"; return false; }
  if (length > kMaxFrameBytes) { error = "frame_too_large"; return false; }
  if (frame.size() != static_cast<std::size_t>(length) + 4) {
    error = frame.size() < static_cast<std::size_t>(length) + 4
        ? "truncated_payload" : "trailing_bytes";
    return false;
  }
  const std::string_view view(reinterpret_cast<const char*>(frame.data() + 4), length);
  if (!IsValidUtf8(view)) { error = "invalid_utf8"; return false; }
  payload.assign(view);
  error.clear();
  return true;
}
}
