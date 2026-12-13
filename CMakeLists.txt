cmake_minimum_required(VERSION 3.16)
project(university_companion LANGUAGES CXX)

find_package(Drogon CONFIG REQUIRED)
find_package(OpenSSL REQUIRED)
find_package(CURL REQUIRED)
add_executable(university_companion src/main.cpp src/catalog_search.cpp)
set_target_properties(university_companion PROPERTIES
    CXX_STANDARD 17
    CXX_STANDARD_REQUIRED YES
    CXX_EXTENSIONS NO
)
target_link_libraries(university_companion PRIVATE Drogon::Drogon CURL::libcurl)
