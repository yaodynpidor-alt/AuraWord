# AuraWord native core build (Linux/macOS dev + CI). The Windows/CMake
# configuration is in CMakeLists.txt; its desktop target is Windows-only and
# has not been compiled in the Linux development sandbox.
CXX ?= g++
CXXFLAGS ?= -std=c++20 -O2 -Wall -Wextra -Wno-unused-parameter
CORE_SRC := \
	core/ooxml/zip.cpp \
	core/ooxml/xml.cpp \
	core/ooxml/read.cpp \
	core/ooxml/write.cpp \
	core/commands/commands.cpp
CORE_HEADERS := $(shell find core -type f -name '*.hpp')
TEST_SRC := tests/test_main.cpp $(CORE_SRC)
CLI_SRC := core/cli.cpp $(CORE_SRC)

.PHONY: test cli clean core

core: build/libcore.a

build/libcore.a: $(CORE_SRC) $(CORE_HEADERS)
	mkdir -p build
	$(CXX) $(CXXFLAGS) -Icore -c $(CORE_SRC)
	ar rcs $@ *.o && rm -f *.o

build/auraword_tests: $(TEST_SRC) $(CORE_HEADERS)
	mkdir -p build
	$(CXX) $(CXXFLAGS) -Icore $(TEST_SRC) -o $@

build/auraword: $(CLI_SRC) $(CORE_HEADERS)
	mkdir -p build
	$(CXX) $(CXXFLAGS) -Icore $(CLI_SRC) -o $@

cli: build/auraword

test: build/auraword_tests
	./build/auraword_tests

clean:
	rm -rf build
