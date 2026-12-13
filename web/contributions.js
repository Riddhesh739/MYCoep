const byId = (id) => document.getElementById(id);

function expect(result) {
    if (result.error) {
        const error = new Error(result.error.message);
        error.code = result.error.code;
        throw error;
    }
    return result.data;
}

function metadata(form) {
    const fields = form.elements;
    const title = fields.title.value.trim();
    if (!title) throw new Error("Enter a resource title.");
    const kind = fields.kind.value;
    return {
        title, kind,
        exam_year: kind === "pyq" && fields.exam_year.value ? Number(fields.exam_year.value) : null,
        exam_type: kind === "pyq" ? fields.exam_type.value.trim() || null : null
    };
}

function examFields(form, section) {
    const sync = () => { section.hidden = form.elements.kind.value !== "pyq"; };
    form.elements.kind.onchange = sync;
    return sync;
}

function dialogOperation(dialog, form, close, message) {
    let busy = false;
    close.onclick = () => { if (!busy) dialog.close(); };
    dialog.oncancel = (event) => { if (busy) event.preventDefault(); };
    return async (work) => {
        if (busy) return;
        busy = true;
        form.inert = true;
        close.disabled = true;
        message.textContent = "Working…";
        try {
            message.textContent = await work() || "";
        } catch (error) {
            message.textContent = error.message;
        } finally {
            busy = false;
            form.inert = false;
            close.disabled = false;
        }
    };
}

export function initializeContributions(client, userId) {
    const dialog = byId("contribution-dialog");
    const form = byId("contribution-form");
    const message = byId("contribution-message");
    const history = byId("contribution-history");
    const storage = client.storage.from("study-resources");
    const syncExam = examFields(form, byId("contribution-exam"));
    const run = dialogOperation(dialog, form, byId("close-contribution"), message);
    let subject;

    async function loadHistory() {
        const result = await client.from("contributions").select("title,status")
            .eq("submitted_by", userId).order("submitted_at", { ascending: false });
        history.replaceChildren();
        if (result.error || !result.data.length) {
            const li = document.createElement("li");
            li.textContent = result.error ? "Could not load your submissions." : "You have no submissions yet.";
            history.append(li);
            return;
        }
        for (const row of result.data) {
            const li = document.createElement("li");
            li.textContent = `${row.title} · ${row.status}`;
            history.append(li);
        }
    }

    form.onsubmit = (event) => {
        event.preventDefault();
        return run(async () => {
            const values = metadata(form);
            const file = form.elements.pdf.files[0];
            if (!file || await file.slice(0, 5).text() !== "%PDF-") throw new Error("Choose a valid PDF.");
            const id = crypto.randomUUID();
            const path = `contributions/${userId}/${id}.pdf`;
            expect(await storage.upload(path, file, { contentType: "application/pdf" }));
            try {
                expect(await client.from("contributions").insert({ id, subject_id: subject.id, ...values }));
            } catch (error) {
                if (["23503", "23505", "23514", "42501"].includes(error.code)) {
                    await storage.remove([path]);
                }
                throw error;
            }
            form.reset();
            syncExam();
            await loadHistory();
            return "Sent for review.";
        });
    };

    return (selectedSubject, requested = {}) => {
        subject = selectedSubject;
        byId("contribution-subject").textContent = `${subject.title} · Semester ${subject.semester === 6 ? "VI" : "V"}`;
        form.reset();
        if (requested.kind) form.elements.kind.value = requested.kind;
        form.elements.exam_year.value = requested.exam_year ?? "";
        form.elements.exam_type.value = requested.exam_type === "midsem" ? "Midsem"
            : requested.exam_type === "endsem" ? "Endsem" : "";
        syncExam();
        history.replaceChildren();
        dialog.showModal();
        return run(loadHistory);
    };
}

export function initializeReviewQueue(client, reloadLibrary) {
    const button = byId("pending-submissions");
    const dialog = byId("review-dialog");
    const form = byId("review-form");
    const message = byId("review-message");
    const selection = byId("review-submission");
    const storage = client.storage.from("study-resources");
    const syncExam = examFields(form, byId("review-exam"));
    const run = dialogOperation(dialog, form, byId("close-review"), message);
    let queue = [];

    function populate() {
        const row = queue.find((item) => item.id === selection.value);
        if (!row) return;
        const fields = form.elements;
        fields.subject_id.value = row.subject_id;
        fields.title.value = row.title;
        fields.kind.value = row.kind;
        fields.exam_year.value = row.exam_year ?? "";
        fields.exam_type.value = row.exam_type ?? "";
        syncExam();
    }

    async function load() {
        form.hidden = true;
        const [pending, subjects] = await Promise.all([
            client.from("contributions").select("id,subject_id,title,kind,exam_year,exam_type,storage_path")
                .eq("status", "pending").order("submitted_at"),
            client.from("subjects").select("id,title,semester").in("semester", [5, 6])
                .is("archived_at", null).order("semester").order("title")
        ]);
        queue = expect(pending);
        const active = expect(subjects);
        if (!queue.length) return "No pending submissions.";
        const names = new Map(active.map((row) => [row.id, row.title]));
        selection.replaceChildren(...queue.map((row) => new Option(
            `${row.title} · ${names.get(row.subject_id) ?? "Archived subject"}`, row.id
        )));
        form.elements.subject_id.replaceChildren(new Option("Choose an active subject", ""),
            ...active.map((row) => new Option(row.title, row.id)));
        populate();
        form.hidden = false;
        return "";
    }

    async function decide(approve) {
        const submission = selection.value;
        const args = { submission_id: submission, approve };
        if (approve) {
            const values = metadata(form);
            Object.assign(args, {
                reviewed_subject: form.elements.subject_id.value,
                reviewed_title: values.title, reviewed_kind: values.kind,
                reviewed_year: values.exam_year, reviewed_exam_type: values.exam_type
            });
        }
        const result = await client.rpc("review_contribution", args);
        if (result.error?.code === "40001") {
            await load();
            return "This submission was already reviewed. Queue refreshed.";
        }
        expect(result);
        if (approve) await reloadLibrary();
        await load();
        return approve ? "Approved and published." : "Submission declined.";
    }

    button.onclick = () => {
        dialog.showModal();
        return run(load);
    };
    selection.onchange = populate;
    form.onsubmit = (event) => {
        event.preventDefault();
        return run(() => decide(true));
    };
    byId("decline-submission").onclick = () => run(() => decide(false));
    byId("review-pdf").onclick = () => {
        const row = queue.find((item) => item.id === selection.value);
        if (!row) return;
        const tab = window.open("about:blank", "_blank");
        return run(async () => {
            if (!tab) throw new Error("Allow pop-ups to open the PDF preview.");
            tab.opener = null;
            try {
                const data = expect(await storage.createSignedUrl(row.storage_path, 120));
                tab.location.replace(data.signedUrl);
            } catch (error) {
                tab.close();
                throw error;
            }
        });
    };
    button.hidden = false;
}
