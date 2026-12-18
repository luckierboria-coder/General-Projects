#include "ipc_protocol.h"
#include <cstdint>
#include <iostream>
#include <string>
#include <vector>

using namespace pic2::ipc;
#define CHECK(condition) do { if (!(condition)) { \
  std::cerr << "CHECK failed at line " << __LINE__ << ": " #condition << "\\n"; \
  return 1; \
} } while (false)

int main() {
  std::string error, decoded;
  std::vector<std::uint8_t> frame;
  const std::string message = R"({"version":1,"type":"hello","requestId":"test"})";
  CHECK(EncodeFrame(message, frame, error));
  CHECK(frame.size() == message.size() + 4);
  CHECK(DecodeFrame(frame, decoded, error));
  CHECK(decoded == message);

  const auto truncatedHeader = std::vector<std::uint8_t>{1, 2, 3};
  CHECK(!DecodeFrame(truncatedHeader, decoded, error) && error == "truncated_header");

  const auto emptyPayload = std::vector<std::uint8_t>{0, 0, 0, 0};
  CHECK(!DecodeFrame(emptyPayload, decoded, error) && error == "empty_payload");

  const auto truncatedPayload = std::vector<std::uint8_t>{3, 0, 0, 0, '{'};
  CHECK(!DecodeFrame(truncatedPayload, decoded, error) && error == "truncated_payload");

  auto trailingBytes = frame;
  trailingBytes.push_back(0);
  CHECK(!DecodeFrame(trailingBytes, decoded, error) && error == "trailing_bytes");

  const auto oversized = std::vector<std::uint8_t>{0x01, 0x00, 0x10, 0x00};
  CHECK(!DecodeFrame(oversized, decoded, error) && error == "frame_too_large");

  const std::string tooLarge(kMaxFrameBytes + 1, 'x');
  CHECK(!EncodeFrame(tooLarge, frame, error) && error == "frame_too_large");

  const std::string invalidUtf8("\\xC3\\x28", 2);
  CHECK(!EncodeFrame(invalidUtf8, frame, error) && error == "invalid_utf8");

  const std::string unicode = "{\"text\":\"你好\"}";
  CHECK(EncodeFrame(unicode, frame, error));
  CHECK(DecodeFrame(frame, decoded, error) && decoded == unicode);

  std::cout << "IPC framing tests passed\\n";
  return 0;
}
