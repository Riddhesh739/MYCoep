const dateFormat = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata"
});

function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
}

function resourceList(resources, openFile, errorMessage) {
    const list = element("ul");
    list.className = "resource-list";
    for (const resource of resources) {
        const row = element("li");
        const button = element("button", resource.title);
        button.type = "button";
        button.className = "text-button resource-link";
        button.onclick = async () => {
            errorMessage.hidden = true;
            button.disabled = true;
            try {
                await openFile(resource.storage_path);
            } catch (error) {
                errorMessage.textContent = error.message;
                errorMessage.hidden = false;
            } finally {
                button.disabled = false;
            }
        };
        const date = new Date(resource.updated_at);
        const detail = resource.kind === "note" && resource.updated_at && !Number.isNaN(date.getTime())
            ? `Updated ${dateFormat.format(date)}`
            : resource.exam_type;
        row.append(button);
        if (detail) row.append(element("small", detail));
        list.append(row);
    }
    return list;
}

function subjectSection(subject, resources, openFile, errorMessage, searching, contribute) {
    const section = element("details");
    section.className = "subject";
    const summary = element("summary");
    summary.append(element("strong", subject.title));
    if (subject.course_code) summary.append(element("span", subject.course_code));
    section.append(summary);
    const content = element("div");
    content.className = "course-content";
    section.append(content);

    const notes = resources.filter((resource) => resource.kind === "note")
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    const papers = resources.filter((resource) => resource.kind === "pyq")
        .sort((a, b) => (b.exam_year ?? 0) - (a.exam_year ?? 0) || a.title.localeCompare(b.title));

    content.append(element("h4", "Notes"), notes.length
        ? resourceList(notes, openFile, errorMessage)
        : element("p", searching ? "No matching notes." : "No notes available."));
    content.append(element("h4", "Previous-year question papers"));
    if (!papers.length) content.append(element("p", searching ? "No matching PYQs." : "No PYQs available."));
    const papersByYear = new Map();
    for (const paper of papers) {
        const year = paper.exam_year ?? "Exam year unavailable";
        if (!papersByYear.has(year)) papersByYear.set(year, []);
        papersByYear.get(year).push(paper);
    }
    for (const [year, group] of papersByYear) {
        content.append(element("h5", year), resourceList(group, openFile, errorMessage));
    }
    if (contribute) {
        const button = element("button", "Help your classmates");
        button.type = "button";
        button.className = "text-button";
        button.setAttribute("aria-label", `Help your classmates in ${subject.title}`);
        button.onclick = () => contribute(subject);
        content.append(button);
    }
    return section;
}

export function initializeLibrary(loadCatalog, openFile, contribute) {
    const status = document.getElementById("library-status");
    const retry = document.getElementById("retry-library");
    const controls = document.getElementById("library-controls");
    const filter = document.getElementById("subject-filter");
    const search = document.getElementById("resource-search");
    const results = document.getElementById("library-results");
    const errorMessage = document.getElementById("resource-error");
    let subjects;
    const expanded = new Set();

    function render() {
        const keywords = search.value.trim().toLocaleLowerCase("en-IN").split(/\s+/).filter(Boolean);
        results.replaceChildren();
        let matches = 0;
        const groups = new Map();
        for (const subject of subjects) {
            if (filter.value && filter.value !== subject.id) continue;
            const resources = subject.resources.filter((resource) => {
                const title = resource.title.toLocaleLowerCase("en-IN");
                return keywords.every((word) => title.includes(word));
            });
            if (keywords.length && !resources.length) continue;
            matches += resources.length;
            const number = subject.semester ?? 5;
            if (!groups.has(number)) {
                const group = element("section");
                group.className = "course-group";
                group.append(element("h3", number === 6 ? "Semester VI" : "Semester V"));
                groups.set(number, group);
                results.append(group);
            }
            const row = subjectSection(subject, resources, openFile, errorMessage, keywords.length > 0, contribute);
            row.open = keywords.length > 0 || expanded.has(subject.id);
            if (!keywords.length) {
                row.ontoggle = () => {
                    if (row.open) expanded.add(subject.id);
                    else expanded.delete(subject.id);
                };
            }
            groups.get(number).append(row);
        }
        if (!results.childElementCount) {
            status.textContent = keywords.length ? "No titles match your search." : "No subjects available.";
        } else if (keywords.length) {
            status.textContent = matches === 1 ? "1 matching resource" : `${matches} matching resources`;
        } else {
            status.textContent = "";
        }
    }

    async function load() {
        retry.hidden = true;
        status.textContent = "Loading resources…";
        try {
            ({ subjects } = await loadCatalog());
        } catch (error) {
            status.textContent = error.message;
            retry.hidden = false;
            return;
        }
        const selected = filter.value;
        const all = element("option", "All subjects");
        all.value = "";
        filter.replaceChildren(all);
        for (const subject of subjects) {
            const option = element("option", `${subject.title} · Semester ${subject.semester === 6 ? "VI" : "V"}`);
            option.value = subject.id;
            filter.append(option);
        }
        filter.value = subjects.some((subject) => subject.id === selected) ? selected : "";
        controls.hidden = !subjects.length;
        filter.onchange = render;
        search.oninput = render;
        render();
    }

    retry.onclick = load;
    return load().then(() => load);
}
