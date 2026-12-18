#pragma once
#include <cstddef>
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace pic2::ipc {
inline constexpr std::uint32_t kProtocolVersion = 1;
inline constexpr std::size_t kMaxFrameBytes = 1024 * 1024;

// Frames are a 4-byte unsigned little-endian byte length followed by UTF-8 JSON.
// These helpers validate framing and UTF-8 only; message schema/authentication is
// validated by the Broker session layer before any request is acted upon.
bool IsValidUtf8(std::string_view value) noexcept;
bool EncodeFrame(std::string_view payload, std::vector<std::uint8_t>& frame,
                 std::string& error);
bool DecodeFrame(const std::vector<std::uint8_t>& frame, std::string& payload,
                 std::string& error);
}
