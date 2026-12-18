#include "ipc_protocol.h"
#include <cassert>
#include <cstdint>
#include <iostream>
#include <string>
#include <vector>

using namespace pic2::ipc;
int main() {
  std::string error, decoded;
  std::vector<std::uint8_t> frame;
  const std::string message = R"({"version":1,"type":"hello","requestId":"test"})";
  assert(EncodeFrame(message, frame, error));
  assert(frame.size() == message.size() + 4);
  assert(DecodeFrame(frame, decoded, error));
  assert(decoded == message);

  auto truncatedHeader = std::vector<std::uint8_t>{1, 2, 3};
  assert(!DecodeFrame(truncatedHeader, decoded, error) && error == "truncated_header");

  auto emptyPayload = std::vector<std::uint8_t>{0, 0, 0, 0};
  assert(!DecodeFrame(emptyPayload, decoded, error) && error == "empty_payload");

  auto truncatedPayload = std::vector<std::uint8_t>{3, 0, 0, 0, '{'};
  assert(!DecodeFrame(truncatedPayload, decoded, error) && error == "truncated_payload");

  auto trailingBytes = frame;
  trailingBytes.push_back(0);
  assert(!DecodeFrame(trailingBytes, decoded, error) && error == "trailing_bytes");

  auto oversized = std::vector<std::uint8_t>{0x01, 0x00, 0x10, 0x00};
  assert(!DecodeFrame(oversized, decoded, error) && error == "frame_too_large");

  const std::string invalidUtf8("\xC3\x28", 2);
  assert(!EncodeFrame(invalidUtf8, frame, error) && error == "invalid_utf8");

  const std::string unicode = u8"{\"text\":\"你好\"}";
  assert(EncodeFrame(unicode, frame, error));
  assert(DecodeFrame(frame, decoded, error) && decoded == unicode);

  std::cout << "IPC framing tests passed\n";
  return 0;
}
