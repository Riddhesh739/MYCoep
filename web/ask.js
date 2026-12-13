const byId = (id) => document.getElementById(id);

export function initializeAsk(search, openResource, contribute) {
    const dialog = byId("ask-dialog");
    const form = byId("ask-form");
    const questionField = byId("ask-question");
    const status = byId("ask-status");
    const list = byId("ask-results");
    const next = byId("ask-next");
    let active = 0;

    function resultRow(resource) {
        const row = document.createElement("li");
        const title = document.createElement(openResource ? "button" : "span");
        title.textContent = resource.title;
        if (openResource) {
            title.type = "button";
            title.className = "text-button resource-link";
            title.onclick = async () => {
                title.disabled = true;
                try {
                    await openResource(resource.storage_path);
                } catch (error) {
                    status.textContent = error.message;
                } finally {
                    title.disabled = false;
                }
            };
        }
        const details = document.createElement("small");
        details.textContent = [
            resource.subject.title, resource.kind === "note" ? "Notes" : "PYQ",
            resource.exam_year, resource.exam_type, resource.exact ? "Match" : "Close match"
        ].filter(Boolean).join(" · ");
        row.append(title, details);
        return row;
    }

    function nextStep(question, answer) {
        if (!answer.subject && !answer.subjects.length) return;
        if (answer.status === "missing" && !contribute) {
            next.textContent = "Sign in through the live app to contribute a missing resource.";
            next.hidden = false;
            return;
        }
        const choose = document.createElement("select");
        choose.setAttribute("aria-label", "Subject");
        if (!answer.subject) {
            choose.append(new Option("Choose a subject", ""));
            for (const subject of answer.subjects) choose.append(new Option(subject.title, subject.id));
            next.append(choose);
        }
        const action = document.createElement("button");
        action.type = "button";
        action.className = "secondary";
        action.textContent = answer.status === "choose_subject" ? "Search this subject" : "Help your classmates";
        action.disabled = !answer.subject;
        choose.onchange = () => { action.disabled = !choose.value; };
        action.onclick = () => {
            const subject = answer.subject ?? answer.subjects.find((item) => item.id === choose.value);
            if (!subject) return;
            if (answer.status === "choose_subject") return ask(question, subject.id);
            dialog.close();
            return contribute(subject, answer);
        };
        next.append(action);
        next.hidden = false;
    }

    async function ask(question, subjectId) {
        const attempt = ++active;
        list.replaceChildren();
        next.replaceChildren();
        next.hidden = true;
        status.textContent = "Searching approved resources…";
        try {
            const answer = await search(question, subjectId);
            if (attempt !== active || !dialog.open) return;
            if (answer.status === "outside_scope") {
                status.textContent = "Ask AI currently searches Semester V resources only.";
                return;
            }
            if (answer.status === "choose_subject") {
                status.textContent = "Which Semester V subject should I search?";
                nextStep(question, answer);
                return;
            }
            status.textContent = answer.status === "found" ? "Matching resources"
                : answer.results.length ? "No exact match. Here are the closest approved resources."
                    : "No matching approved resource was found.";
            list.append(...answer.results.map(resultRow));
            if (answer.status === "missing") nextStep(question, answer);
        } catch (error) {
            if (attempt === active && dialog.open) status.textContent = error.message;
        }
    }

    byId("open-ask").onclick = () => dialog.showModal();
    byId("close-ask").onclick = () => dialog.close();
    dialog.onclose = () => { ++active; status.textContent = ""; list.replaceChildren(); next.hidden = true; };
    form.onsubmit = (event) => {
        event.preventDefault();
        return ask(questionField.value.trim());
    };
}
