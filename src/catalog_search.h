#pragma once

#include <json/json.h>
#include <string>

Json::Value searchCatalog(const Json::Value& catalog, const std::string& question,
                          const std::string& selectedSubject);
