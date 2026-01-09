#include <react/renderer/graphics/Rect.h>
#include <functional>

int main() {
  facebook::react::Rect r{};
  std::hash<facebook::react::Rect> h;
  return (int)h(r);
}
