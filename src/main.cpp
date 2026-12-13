#include <drogon/drogon.h>
#include <curl/curl.h>
#include <trantor/utils/ConcurrentTaskQueue.h>
#include "catalog_search.h"

#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <functional>
#include <iostream>
#include <memory>
#include <regex>
#include <stdexcept>
#include <string>
#include <utility>

namespace {
using namespace drogon;
using Reply = std::function<void(const HttpResponsePtr&)>;
constexpr auto profilePath = "/rest/v1/student_profiles";

std::size_t receiveBody(char* bytes, std::size_t size, std::size_t count, void* context) {
    try {
        static_cast<std::string*>(context)->append(bytes, size * count);
        return size * count;
    } catch (...) {
        return 0;
    }
}

std::string env(const char* name) {
    const auto* value = std::getenv(name);
    return value ? value : "";
}

HttpResponsePtr jsonResponse(const Json::Value& body, HttpStatusCode status = k200OK) {
    auto response = HttpResponse::newHttpJsonResponse(body);
    response->setStatusCode(status);
    response->addHeader("Cache-Control", "no-store");
    return response;
}

HttpResponsePtr errorResponse(HttpStatusCode status, const char* message) {
    Json::Value body;
    body["error"] = message;
    return jsonResponse(body, status);
}

HttpResponsePtr answerQuestion(const HttpRequestPtr& request, const Json::Value& catalog) {
    const auto body = request->getJsonObject();
    if (!body || !body->isObject() || !(*body)["question"].isString()) {
        return errorResponse(k400BadRequest, "Enter a question about a Semester V resource.");
    }
    const auto question = (*body)["question"].asString();
    if (question.size() > 1000 || question.find_first_not_of(" \t\r\n") == std::string::npos) {
        return errorResponse(k400BadRequest, "Enter a short question about a Semester V resource.");
    }
    const auto& subject = (*body)["subject_id"];
    if (!subject.isNull() && (!subject.isString() || subject.asString().size() > 240)) {
        return errorResponse(k400BadRequest, "Choose a valid subject.");
    }
    return jsonResponse(searchCatalog(catalog, question, subject.asString()));
}

class StudentApi {
public:
    StudentApi(std::string url, std::string key, Json::Value syllabus)
        : url_(std::move(url)), key_(std::move(key)), syllabus_(std::move(syllabus)) {}

    void handle(const HttpRequestPtr& request, Reply reply) const {
        const auto authorization = request->getHeader("authorization");
        if (authorization.compare(0, 7, "Bearer ") != 0 || authorization.size() <= 7) {
            reply(errorResponse(k401Unauthorized, "Sign in with Google to continue."));
            return;
        }

        if (request->path() == "/api/profile" && request->method() == Post) {
            static const std::regex misPattern("^[A-Z0-9-]{3,32}$");
            const auto body = request->getJsonObject();
            if (!body || !body->isObject() || !(*body)["mis_id"].isString()
                || !std::regex_match((*body)["mis_id"].asString(), misPattern)) {
                reply(errorResponse(k400BadRequest, "Enter a valid MIS ID."));
                return;
            }
            registerProfile(authorization, (*body)["mis_id"].asString(), std::move(reply));
            return;
        }

        const bool asking = request->path() == "/api/ask";
        if (asking || request->path() == "/api/library") {
            call(authorization, Post, "/rest/v1/rpc/third_year_library",
                 Json::Value(Json::objectValue), [reply = std::move(reply), asking, request](const HttpResponsePtr& upstream) {
                if (upstream->statusCode() != k200OK) {
                    if (upstream->statusCode() == k401Unauthorized || upstream->statusCode() == k403Forbidden) {
                        reply(upstreamError(upstream));
                    } else {
                        reply(errorResponse(k502BadGateway, "Could not load the resource library. Try again shortly."));
                    }
                    return;
                }
                const auto catalog = upstream->getJsonObject();
                if (!catalog || catalog->isNull()) {
                    reply(errorResponse(k403Forbidden, "Complete your MIS ID registration to continue."));
                    return;
                }
                if (!catalog->isObject() || !(*catalog)["subjects"].isArray()) {
                    reply(errorResponse(k502BadGateway, "Could not load the resource library."));
                    return;
                }
                reply(asking ? answerQuestion(request, *catalog) : jsonResponse(*catalog));
            });
            return;
        }

        call(authorization, Get, profilePath, {},
             [this, reply = std::move(reply), showSyllabus = request->path() == "/api/syllabus"]
             (const HttpResponsePtr& upstream) {
            if (upstream->statusCode() != k200OK) {
                reply(upstreamError(upstream));
                return;
            }
            const auto rows = upstream->getJsonObject();
            if (!rows || !rows->isArray()) {
                reply(errorResponse(k502BadGateway, "Could not load your student profile."));
                return;
            }
            if (showSyllabus) {
                reply(rows->empty()
                    ? errorResponse(k403Forbidden, "Complete your MIS ID registration to continue.")
                    : jsonResponse(syllabus_));
                return;
            }
            Json::Value profile(Json::objectValue);
            if (!rows->empty()) profile["mis_id"] = (*rows)[0]["mis_id"];
            reply(jsonResponse(profile));
        });
    }

private:
    static HttpResponsePtr upstreamError(const HttpResponsePtr& response) {
        LOG_WARN << "Supabase request returned HTTP " << static_cast<int>(response->statusCode());
        if (response->statusCode() == k401Unauthorized || response->statusCode() == k403Forbidden) {
            return errorResponse(k401Unauthorized, "Your session could not be verified. Sign in again.");
        }
        return errorResponse(k502BadGateway, "The sign-in service is unavailable. Try again shortly.");
    }

    void call(const std::string& authorization, HttpMethod method, const std::string& path,
              const Json::Value& body, Reply callback) const {
        if (requests_.getTaskCount() >= 32) {
            callback(errorResponse(k503ServiceUnavailable, "The sign-in service is busy. Try again shortly."));
            return;
        }
        requests_.runTaskInQueue([this, authorization, method, path, body, callback = std::move(callback)] {
            std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> client(curl_easy_init(), curl_easy_cleanup);
            curl_slist* rawHeaders = nullptr;
            const auto addHeader = [&](const std::string& header) {
                auto* updated = curl_slist_append(rawHeaders, header.c_str());
                if (updated) rawHeaders = updated;
                return updated != nullptr;
            };
            const bool headersReady = addHeader("apikey: " + key_) &&
                addHeader("Authorization: " + authorization) &&
                (method != Post || addHeader("Content-Type: application/json")) &&
                (method != Post || path != profilePath || addHeader("Prefer: return=minimal"));
            std::unique_ptr<curl_slist, decltype(&curl_slist_free_all)> headers(rawHeaders, curl_slist_free_all);
            if (!headersReady || !client) {
                callback(errorResponse(k502BadGateway, "The sign-in service is unavailable."));
                return;
            }
            const auto url = url_ + path;
            auto* handle = client.get();
            std::string received;
            std::string payload;
            curl_easy_setopt(handle, CURLOPT_URL, url.c_str());
            curl_easy_setopt(handle, CURLOPT_HTTPHEADER, headers.get());
            curl_easy_setopt(handle, CURLOPT_NOSIGNAL, 1L);
            curl_easy_setopt(handle, CURLOPT_TIMEOUT, 10L);
            curl_easy_setopt(handle, CURLOPT_WRITEFUNCTION, receiveBody);
            curl_easy_setopt(handle, CURLOPT_WRITEDATA, &received);
            if (method == Post) {
                Json::StreamWriterBuilder writer;
                payload = Json::writeString(writer, body);
                curl_easy_setopt(handle, CURLOPT_POSTFIELDS, payload.c_str());
            }
            const auto result = curl_easy_perform(handle);
            long status = 0;
            curl_easy_getinfo(handle, CURLINFO_RESPONSE_CODE, &status);
            if (result != CURLE_OK || status < 100 || status > 599) {
                std::cerr << "Supabase HTTPS failure: " << curl_easy_strerror(result) << '\n';
                callback(errorResponse(k502BadGateway, "The sign-in service is unavailable."));
                return;
            }
            auto response = HttpResponse::newHttpResponse();
            response->setStatusCode(static_cast<HttpStatusCode>(status));
            response->setContentTypeCode(CT_APPLICATION_JSON);
            response->setBody(std::move(received));
            callback(response);
        });
    }

    void registerProfile(const std::string& authorization, const std::string& mis, Reply reply) const {
        call(authorization, Get, "/auth/v1/user", {},
             [this, authorization, mis, reply = std::move(reply)](const HttpResponsePtr& userResponse) {
            if (userResponse->statusCode() != k200OK) {
                reply(upstreamError(userResponse));
                return;
            }
            const auto user = userResponse->getJsonObject();
            if (!user || !user->isObject() || !(*user)["id"].isString()) {
                reply(errorResponse(k502BadGateway, "Could not verify your account."));
                return;
            }
            Json::Value profile;
            profile["user_id"] = (*user)["id"];
            profile["mis_id"] = mis;
            call(authorization, Post, profilePath, profile,
                 [mis, reply](const HttpResponsePtr& created) {
                if (created->statusCode() == k201Created) {
                    Json::Value result;
                    result["mis_id"] = mis;
                    reply(jsonResponse(result, k201Created));
                } else if (created->statusCode() == k409Conflict) {
                    reply(errorResponse(k409Conflict, "This account or MIS ID is already registered. Sign in again or contact the owner."));
                } else {
                    reply(upstreamError(created));
                }
            });
        });
    }

    std::string url_;
    std::string key_;
    Json::Value syllabus_;
    mutable trantor::ConcurrentTaskQueue requests_{4, "Supabase"};
};

Json::Value previewLibrary(const Json::Value& syllabus) {
    Json::Value catalog;
    catalog["subjects"] = Json::Value(Json::arrayValue);
    for (const auto number : {5, 6}) {
        const auto key = number == 5 ? "semester_v" : "semester_vi";
        for (const auto& course : syllabus[key]["courses"]) {
            if (course[0].asString() != "PCC") continue;
            Json::Value subject;
            subject["id"] = course[1];
            subject["course_code"] = course[1];
            subject["title"] = course[2];
            subject["semester"] = number;
            subject["resources"] = Json::Value(Json::arrayValue);
            catalog["subjects"].append(subject);
        }
    }
    return catalog;
}
}  // namespace

int main(int argc, char* argv[]) {
    try {
        if (curl_global_init(CURL_GLOBAL_DEFAULT) != CURLE_OK) {
            throw std::runtime_error("Could not initialize the HTTPS client.");
        }
        struct CurlCleanup { ~CurlCleanup() { curl_global_cleanup(); } } curlCleanup;
        const bool preview = argc == 2 && std::string(argv[1]) == "--preview";
        if (argc > 1 && !preview) throw std::runtime_error("Usage: university_companion [--preview]");

        const auto url = env("SUPABASE_URL");
        const auto key = env("SUPABASE_PUBLISHABLE_KEY");
        if (!preview && (!std::regex_match(url, std::regex(R"(https://[a-z0-9]+\.supabase\.co)"))
            || key.rfind("sb_publishable_", 0) != 0)) {
            throw std::runtime_error("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, or use --preview.");
        }

        std::ifstream data("data/syllabus.json");
        Json::Value syllabus;
        Json::CharReaderBuilder reader;
        std::string errors;
        if (!data || !Json::parseFromStream(reader, data, &syllabus, &errors)) {
            throw std::runtime_error("Run from the project root with data/syllabus.json available.");
        }

        const auto webRoot = std::filesystem::absolute("web");
        const auto index = (webRoot / "index.html").string();
        if (!std::filesystem::exists(index)) throw std::runtime_error("Missing web/index.html.");

        Json::Value config;
        config["preview"] = preview;
        if (!preview) {
            config["supabase_url"] = url;
            config["publishable_key"] = key;
        }
        const StudentApi api(url, key, syllabus);
        const auto sampleLibrary = previewLibrary(syllabus);
        const auto portSetting = preview ? std::string{} : env("PORT");
        unsigned short port = 8080;
        if (!portSetting.empty()) {
            if (!std::regex_match(portSetting, std::regex("[0-9]{1,5}"))) {
                throw std::runtime_error("PORT must be between 1 and 65535.");
            }
            const auto configuredPort = std::stoul(portSetting);
            if (configuredPort == 0 || configuredPort > 65535) {
                throw std::runtime_error("PORT must be between 1 and 65535.");
            }
            port = static_cast<unsigned short>(configuredPort);
        }
        app().setDocumentRoot(webRoot.string())
            .setClientMaxBodySize(4096)
            .addListener(portSetting.empty() ? "127.0.0.1" : "0.0.0.0", port);

        app().registerHandler("/", [index](const HttpRequestPtr&, Reply&& reply) {
            reply(HttpResponse::newFileResponse(index));
        }, {Get});
        app().registerHandler("/api/config", [&config](const HttpRequestPtr&, Reply&& reply) {
            reply(jsonResponse(config));
        }, {Get});
        app().registerHandler("/api/profile", [&api, preview](const HttpRequestPtr& req, Reply&& reply) {
            if (preview) {
                reply(errorResponse(k403Forbidden, "Accounts are disabled in the local preview."));
                return;
            }
            api.handle(req, std::move(reply));
        }, {Get, Post});
        app().registerHandler("/api/syllabus", [&api, &syllabus, preview](const HttpRequestPtr& req, Reply&& reply) {
            if (preview) {
                reply(jsonResponse(syllabus));
                return;
            }
            api.handle(req, std::move(reply));
        }, {Get});
        app().registerHandler("/api/library", [&api, &sampleLibrary, preview](const HttpRequestPtr& req, Reply&& reply) {
            if (preview) {
                reply(jsonResponse(sampleLibrary));
                return;
            }
            api.handle(req, std::move(reply));
        }, {Get});
        app().registerHandler("/api/ask", [&api, &sampleLibrary, preview](const HttpRequestPtr& req, Reply&& reply) {
            if (preview) {
                reply(answerQuestion(req, sampleLibrary));
                return;
            }
            api.handle(req, std::move(reply));
        }, {Post});
        app().run();
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
