#include "catalog_search.h"

#include <algorithm>
#include <cctype>
#include <regex>
#include <sstream>
#include <unordered_set>
#include <utility>
#include <vector>

namespace {
using Tokens = std::vector<std::string>;

std::string examType(const std::string& word) {
    if (word == "midsem" || word == "midterm" || word == "mse") return "midsem";
    if (word == "endsem" || word == "endterm" || word == "ese" || word == "final") return "endsem";
    return "";
}

Tokens tokenize(std::string value) {
    for (char& ch : value) {
        const auto byte = static_cast<unsigned char>(ch);
        if (byte < 128) ch = std::isalnum(byte) ? static_cast<char>(std::tolower(byte)) : ' ';
    }
    static const std::regex mid(R"(\bmid\s+(sem(ester)?|term)\b)");
    static const std::regex end(R"(\bend\s+(sem(ester)?|term)\b)");
    static const std::regex paper(R"(\b(previous|past)\s+(year\s+)?(question\s+)?papers?\b)");
    static const std::regex questionPaper(R"(\bquestion\s+papers?\b)");
    value = std::regex_replace(value, mid, "midsem");
    value = std::regex_replace(value, end, "endsem");
    value = std::regex_replace(value, paper, "pyq");
    value = std::regex_replace(value, questionPaper, "pyq");
    Tokens words;
    std::istringstream stream(value);
    for (std::string word; stream >> word;) {
        if (word == "engg") word = "engineering";
        else if (word == "pyqs" || word == "paper" || word == "papers") word = "pyq";
        else if (word == "notes") word = "note";
        const auto exam = examType(word);
        words.push_back(exam.empty() ? word : exam);
    }
    return words;
}

bool contains(const Tokens& words, const std::string& word) {
    return std::find(words.begin(), words.end(), word) != words.end();
}

bool nearWord(const std::string& a, const std::string& b) {
    if (a == b) return true;
    if (a.size() < 5 || b.size() < 5 || a.size() + 1 < b.size() || b.size() + 1 < a.size()) return false;
    const auto& shorter = a.size() <= b.size() ? a : b;
    const auto& longer = a.size() <= b.size() ? b : a;
    std::size_t i = 0, j = 0;
    bool difference = false;
    while (i < shorter.size() && j < longer.size()) {
        if (shorter[i] == longer[j]) { ++i; ++j; continue; }
        if (difference) return false;
        difference = true;
        if (shorter.size() == longer.size()) ++i;
        ++j;
    }
    return !difference || j == longer.size();
}

bool nearAny(const Tokens& words, const std::string& word) {
    return std::any_of(words.begin(), words.end(), [&](const auto& token) { return nearWord(token, word); });
}

int ordinal(const std::string& word) {
    static const Tokens names{"", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"};
    static const Tokens roman{"", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii"};
    static const Tokens digits{"", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"};
    for (int n = 1; n <= 8; ++n) {
        if (word == names[n] || word == roman[n] || word == digits[n] || word == std::to_string(n)) return n;
    }
    return 0;
}

int requestedSemester(const Tokens& words) {
    int semester = 0;
    for (std::size_t i = 0; i < words.size(); ++i) {
        if ((words[i] == "semester" || words[i] == "sem" || words[i] == "year") && i + 1 < words.size()) {
            const auto number = ordinal(words[i + 1]);
            if (number && words[i] == "year" && number != 3) return -1;
            if (number && words[i] != "year") {
                if ((number != 5 && number != 6) || (semester && semester != number)) return -1;
                semester = number;
            }
        }
        if (i + 1 < words.size() && (words[i + 1] == "year" || words[i + 1] == "semester" || words[i + 1] == "sem")) {
            const auto number = ordinal(words[i]);
            if (number && words[i + 1] == "year" && number != 3) return -1;
            if (number && words[i + 1] != "year") {
                if ((number != 5 && number != 6) || (semester && semester != number)) return -1;
                semester = number;
            }
        }
    }
    return semester;
}

std::string acronym(const Tokens& words) {
    if (words == Tokens{"database", "management", "systems"}) return "dbms";
    std::string result;
    for (const auto& word : words) result += word.front();
    return result;
}

int subjectScore(const Tokens& query, const Json::Value& subject) {
    const auto name = tokenize(subject["title"].asString());
    const auto code = tokenize(subject["course_code"].asString());
    if (!code.empty() && std::search(query.begin(), query.end(), code.begin(), code.end()) != query.end()) return 100;
    if (!name.empty() && std::search(query.begin(), query.end(), name.begin(), name.end()) != query.end()) return 90 + static_cast<int>(name.size());
    if (name.size() >= 2 && contains(query, acronym(name))) return 85;
    int hits = 0;
    for (const auto& word : name) {
        if (nearAny(query, word)) ++hits;
    }
    return hits * 10;
}

Json::Value subjectDetails(const Json::Value& subject) {
    Json::Value details;
    details["id"] = subject["id"];
    details["title"] = subject["title"];
    details["semester"] = subject["semester"];
    return details;
}

struct Match {
    Json::Value data;
    int score;
    bool exact;
};
}  // namespace

Json::Value searchCatalog(const Json::Value& catalog, const std::string& question,
                          const std::string& selectedSubject) {
    const auto words = tokenize(question);
    Json::Value result;
    result["results"] = Json::Value(Json::arrayValue);
    result["subjects"] = Json::Value(Json::arrayValue);
    const auto semester = requestedSemester(words);
    if (semester < 0) {
        result["status"] = "outside_scope";
        return result;
    }

    const Json::Value* subject = nullptr;
    const Json::Value* selected = nullptr;
    int topScore = 0;
    bool ambiguous = false;
    for (const auto& item : catalog["subjects"]) {
        if (semester && item["semester"].asInt() != semester) continue;
        result["subjects"].append(subjectDetails(item));
        if (!selectedSubject.empty() && item["id"].asString() == selectedSubject) selected = &item;
        const auto score = subjectScore(words, item);
        if (score > topScore) {
            subject = &item;
            topScore = score;
            ambiguous = false;
        } else if (score && score == topScore) {
            ambiguous = true;
        }
    }
    if (selected) subject = selected;
    else if (ambiguous) subject = nullptr;
    if (subject) result["subject"] = subjectDetails(*subject);

    const auto wantsNotes = contains(words, "note");
    const auto wantsPaper = contains(words, "pyq") || contains(words, "midsem") || contains(words, "endsem");
    const std::string kind = wantsNotes == wantsPaper ? "" : wantsNotes ? "note" : "pyq";
    const bool mid = contains(words, "midsem");
    const bool end = contains(words, "endsem");
    const std::string exam = mid == end ? "" : mid ? "midsem" : "endsem";
    std::unordered_set<int> years;
    for (const auto& word : words) {
        if (word.size() == 4 && word[0] >= '1' && word[0] <= '2' &&
            std::all_of(word.begin(), word.end(), [](char ch) { return ch >= '0' && ch <= '9'; })) {
            years.insert(std::stoi(word));
        }
    }
    if (!kind.empty()) result["kind"] = kind;
    if (!exam.empty()) result["exam_type"] = exam;
    if (years.size() == 1) result["exam_year"] = *years.begin();

    static const std::unordered_set<std::string> stop{
        "a", "an", "any", "are", "available", "can", "could", "do", "does", "find", "for",
        "from", "get", "give", "have", "i", "in", "is", "me", "my", "need", "of", "on", "or", "our", "please",
        "search", "show", "some", "subject", "the", "there", "this", "to", "want", "we", "what", "where",
        "which", "with", "you", "year", "sem", "semester", "note", "pyq", "midsem", "endsem", "and", "tell", "whether"
    };
    const auto subjectWords = subject ? tokenize((*subject)["title"].asString()) : Tokens{};
    const auto courseWords = subject ? tokenize((*subject)["course_code"].asString()) : Tokens{};
    const auto initials = acronym(subjectWords);
    Tokens keywords;
    for (std::size_t i = 0; i < words.size(); ++i) {
        const auto& word = words[i];
        const bool qualifier = ordinal(word) && ((i > 0 && (words[i - 1] == "sem" || words[i - 1] == "semester" || words[i - 1] == "year")) ||
            (i + 1 < words.size() && (words[i + 1] == "year" || words[i + 1] == "semester" || words[i + 1] == "sem")));
        const bool year = word.size() == 4 && std::all_of(word.begin(), word.end(), [](char ch) { return ch >= '0' && ch <= '9'; }) &&
            years.count(std::stoi(word));
        if (!qualifier && !year && !stop.count(word) && !nearAny(subjectWords, word) &&
            !contains(courseWords, word) && word != initials && !contains(keywords, word)) {
            keywords.push_back(word);
        }
    }
    if ((ambiguous && !subject) || (!subject && keywords.empty() && !wantsNotes && !wantsPaper && years.empty())) {
        result["status"] = "choose_subject";
        return result;
    }

    std::vector<Match> matches;
    for (const auto& item : catalog["subjects"]) {
        if (semester && item["semester"].asInt() != semester) continue;
        if (subject && subject != &item) continue;
        for (const auto& resource : item["resources"]) {
            const bool sameKind = kind.empty() || resource["kind"].asString() == kind;
            if (!sameKind) continue;
            const auto title = tokenize(resource["title"].asString());
            const auto examWords = tokenize(resource["exam_type"].asString());
            int titleScore = 0;
            bool allKeywords = true;
            for (const auto& word : keywords) {
                if (contains(title, word) || contains(examWords, word)) titleScore += 10;
                else if (nearAny(title, word)) { titleScore += 5; allKeywords = false; }
                else allKeywords = false;
            }
            const bool yearMatch = years.empty() || (resource["exam_year"].isInt()
                ? years.count(resource["exam_year"].asInt()) != 0
                : std::any_of(years.begin(), years.end(), [&](int year) { return contains(title, std::to_string(year)); }));
            const bool examMatch = exam.empty() || contains(examWords, exam) || (examWords.empty() && contains(title, exam));
            if (!subject && ((!keywords.empty() && !titleScore) ||
                (keywords.empty() && !years.empty() && !yearMatch))) continue;
            const bool exact = allKeywords && yearMatch && examMatch;
            auto match = resource;
            match["subject"] = subjectDetails(item);
            match["exact"] = exact;
            matches.push_back({std::move(match), titleScore + (yearMatch ? 5 : 0) + (examMatch ? 4 : 0), exact});
        }
    }
    std::stable_sort(matches.begin(), matches.end(), [](const auto& a, const auto& b) {
        if (a.exact != b.exact) return a.exact;
        return a.score > b.score;
    });
    for (std::size_t i = 0; i < matches.size() && i < 5; ++i) result["results"].append(matches[i].data);
    result["status"] = !matches.empty() && matches.front().exact ? "found" : "missing";
    return result;
}
