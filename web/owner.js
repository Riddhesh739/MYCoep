const bucketName = "study-resources";

function options(select, placeholder, rows) {
    select.replaceChildren(new Option(placeholder, ""));
    for (const row of rows) {
        select.add(new Option(row.archived_at ? `${row.title} (archived)` : row.title, row.id));
    }
}

function subjectId(title) {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `${slug || "subject"}-${crypto.randomUUID()}`;
}

function expect(result) {
    if (result.error) {
        const failure = new Error(result.error.message);
        failure.code = result.error.code;
        throw failure;
    }
    return result.data;
}

export async function initializeOwnerEditor(client, reloadLibrary) {
    const access = await client.rpc("is_library_owner");
    if (access.error) throw new Error("Could not check edit permissions.");
    if (access.data !== true) return;

    const toggle = document.getElementById("edit-library");
    const editor = document.getElementById("library-editor");
    const subjectForm = document.getElementById("subject-editor");
    const resourceForm = document.getElementById("resource-editor");
    const subjectSelect = document.getElementById("edit-subject");
    const resourceSelect = document.getElementById("edit-resource");
    const archiveSubject = document.getElementById("archive-subject");
    const archiveResource = document.getElementById("archive-resource");
    const examFields = document.getElementById("exam-fields");
    const pdfLabel = document.getElementById("pdf-label");
    const status = document.getElementById("editor-status");
    const error = document.getElementById("editor-error");
    const subjectFields = subjectForm.elements;
    const resourceFields = resourceForm.elements;
    const storage = client.storage.from(bucketName);
    let subjects = [];
    let resources = [];
    let busy = false;

    const selectedSubject = () => subjects.find((row) => row.id === subjectSelect.value);
    const selectedResource = () => resources.find((row) => row.id === resourceSelect.value);

    function report(message) {
        error.textContent = message;
        error.hidden = !message;
    }

    async function operation(work) {
        if (busy) return;
        busy = true;
        editor.inert = true;
        toggle.disabled = true;
        report("");
        status.textContent = "Working…";
        try {
            status.textContent = await work() || "";
        } catch (failure) {
            status.textContent = "";
            report(failure.message);
        } finally {
            busy = false;
            editor.inert = false;
            toggle.disabled = false;
        }
    }

    function showResource() {
        const row = selectedResource();
        resourceFields.title.value = row?.title ?? "";
        resourceFields.kind.value = row?.kind ?? "note";
        resourceFields.exam_year.value = row?.exam_year ?? "";
        resourceFields.exam_type.value = row?.exam_type ?? "";
        resourceFields.pdf.value = "";
        resourceFields.pdf.required = !row;
        pdfLabel.textContent = row ? "Replace PDF (optional)" : "PDF";
        archiveResource.hidden = !row;
        archiveResource.textContent = row?.archived_at ? "Restore resource" : "Archive resource";
        examFields.hidden = resourceFields.kind.value !== "pyq";
    }

    async function showSubject(resourceId = "") {
        const row = selectedSubject();
        subjectFields.title.value = row?.title ?? "";
        subjectFields.course_code.value = row?.course_code ?? "";
        subjectFields.semester.value = row?.semester ?? 5;
        subjectFields.display_order.value = row?.display_order ?? 0;
        archiveSubject.hidden = !row;
        archiveSubject.textContent = row?.archived_at ? "Restore subject" : "Archive subject";
        resourceForm.hidden = true;
        resources = row ? expect(await client.from("resources").select("*")
            .eq("subject_id", row.id).order("title")) : [];
        options(resourceSelect, "Add a resource", resources);
        resourceSelect.value = resources.some((item) => item.id === resourceId) ? resourceId : "";
        showResource();
        resourceForm.hidden = !row;
    }

    async function load(subjectId = "", resourceId = "") {
        subjects = expect(await client.from("subjects").select("*").in("semester", [5, 6])
            .order("semester").order("display_order").order("title"));
        options(subjectSelect, "Add a subject", subjects);
        subjectSelect.value = subjects.some((item) => item.id === subjectId) ? subjectId : "";
        await showSubject(resourceId);
    }

    async function update(table, row, values) {
        const result = await client.from(table).update(values).eq("id", row.id)
            .eq("updated_at", row.updated_at).select("id").maybeSingle();
        const saved = expect(result);
        if (!saved) {
            const failure = new Error("This item changed in another session. Reopen Edit page and try again.");
            failure.code = "40001";
            throw failure;
        }
        return saved;
    }

    async function refresh(subject, resource) {
        await Promise.all([load(subject, resource), reloadLibrary()]);
    }

    toggle.onclick = async () => {
        editor.hidden = !editor.hidden;
        toggle.setAttribute("aria-expanded", String(!editor.hidden));
        toggle.textContent = editor.hidden ? "Edit page" : "Close editor";
        if (!editor.hidden) await operation(() => load());
    };
    subjectSelect.onchange = () => operation(() => showSubject());
    resourceSelect.onchange = showResource;
    resourceFields.kind.onchange = () => { examFields.hidden = resourceFields.kind.value !== "pyq"; };

    subjectForm.onsubmit = (event) => {
        event.preventDefault();
        return operation(async () => {
            const title = subjectFields.title.value.trim();
            if (!title) throw new Error("Enter a subject name.");
            const values = {
                title, course_code: subjectFields.course_code.value.trim() || null,
                display_order: Number(subjectFields.display_order.value),
                semester: Number(subjectFields.semester.value)
            };
            const row = selectedSubject();
            const id = row?.id ?? subjectId(title);
            if (row) await update("subjects", row, values);
            else expect(await client.from("subjects").insert({ id, ...values }));
            await refresh(id);
            return "Subject saved.";
        });
    };

    archiveSubject.onclick = () => operation(async () => {
        const row = selectedSubject();
        await update("subjects", row, { archived_at: row.archived_at ? null : new Date().toISOString() });
        await refresh(row.id);
        return row.archived_at ? "Subject restored." : "Subject archived.";
    });

    resourceForm.onsubmit = (event) => {
        event.preventDefault();
        return operation(async () => {
            const subject = selectedSubject();
            const row = selectedResource();
            const title = resourceFields.title.value.trim();
            if (!title) throw new Error("Enter a resource title.");
            const kind = resourceFields.kind.value;
            const file = resourceFields.pdf.files[0];
            const values = {
                title, kind,
                exam_year: kind === "pyq" && resourceFields.exam_year.value
                    ? Number(resourceFields.exam_year.value) : null,
                exam_type: kind === "pyq" ? resourceFields.exam_type.value.trim() || null : null
            };
            if (file) {
                const signature = await file.slice(0, 5).text();
                if (signature !== "%PDF-") throw new Error("Choose a valid PDF.");
                values.storage_path = `${subject.id}/${crypto.randomUUID()}.pdf`;
                expect(await storage.upload(values.storage_path, file, { contentType: "application/pdf" }));
            } else if (!row) {
                throw new Error("Choose a PDF to add this resource.");
            }
            let saved;
            try {
                saved = row
                    ? await update("resources", row, values)
                    : expect(await client.from("resources").insert({ subject_id: subject.id, ...values })
                        .select("id").single());
            } catch (failure) {
                if (file && ["23514", "23505", "40001"].includes(failure.code)) {
                    await storage.remove([values.storage_path]);
                }
                throw failure;
            }
            await refresh(subject.id, saved.id);
            return "Resource saved.";
        });
    };

    archiveResource.onclick = () => operation(async () => {
        const row = selectedResource();
        await update("resources", row, { archived_at: row.archived_at ? null : new Date().toISOString() });
        await refresh(selectedSubject().id, row.id);
        return row.archived_at ? "Resource restored." : "Resource archived.";
    });
    toggle.hidden = false;
    return true;
}
