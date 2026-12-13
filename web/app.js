import { initializeLibrary } from "./library.js";
import { initializeOwnerEditor } from "./owner.js";
import { initializeContributions, initializeReviewQueue } from "./contributions.js";
import { initializeAsk } from "./ask.js";

const byId = (id) => document.getElementById(id);
const pendingKey = "university-companion.pending-mis";
const misPattern = /^[A-Z0-9-]{3,32}$/;
let supabase;
let registering = true;

async function api(path, session, body) {
    const headers = {};
    if (session) headers.Authorization = `Bearer ${session.access_token}`;
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(`/api/${path}`, {
        method: body ? "POST" : "GET",
        headers,
        body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The request failed.");
    return data;
}

function showError(message) {
    byId("status").hidden = true;
    byId("error").textContent = message;
    byId("error").hidden = !message;
}

function showSignIn() {
    byId("status").hidden = true;
    byId("sign-in").hidden = false;
    byId("sign-in-title").textContent = registering ? "Create your student account" : "Student sign-in";
    byId("sign-in-help").textContent = registering
        ? "Enter your MIS ID before continuing to Google."
        : "Use the Google account you registered with.";
    byId("mis-field").hidden = !registering;
    byId("mis-id").required = registering;
    byId("switch-mode").textContent = registering ? "Already registered? Sign in" : "New student? Register";
}

function element(tag, value) {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    return node;
}

function courseTable(courses, title) {
    const scroller = element("div");
    scroller.className = "table-scroll";
    scroller.tabIndex = 0;
    scroller.setAttribute("role", "region");
    scroller.setAttribute("aria-label", title);
    const table = element("table");
    const header = table.createTHead().insertRow();
    for (const label of ["Type", "Code", "Course", "L", "T", "P", "S", "Credits", "Theory (%)", "Lab (%)"]) {
        const cell = element("th", label);
        cell.scope = "col";
        header.append(cell);
    }
    const tbody = table.createTBody();
    for (const course of courses) {
        const row = tbody.insertRow();
        for (const field of course) row.insertCell().textContent = field;
    }
    scroller.append(table);
    const legend = element("p", "L · Lecture, T · Tutorial, P · Practical, S · Self-study. Theory: MSE / TA / ESE. Lab: CIE / ESE.");
    legend.className = "legend";
    return [scroller, legend];
}

function semester(title, courses, credits) {
    const details = element("details");
    const summary = element("summary");
    const name = element("strong", title);
    const total = element("span", `${credits} credits`);
    summary.append(name, total);
    details.append(summary, ...courseTable(courses, `${title} courses`));
    return details;
}

function showSyllabus(data, preview) {
    byId("status").hidden = true;
    byId("sign-in").hidden = true;
    byId("overview").hidden = false;
    byId("sign-out").hidden = preview;
    byId("preview-label").hidden = !preview;
    byId("curriculum-title").textContent = data.title;
    byId("academic-year").textContent = `Academic year ${data.academic_year}`;
    byId("syllabus-pdf").href = data.pdf_url;

    const v = data.semester_v;
    const vi = data.semester_vi;
    const first = semester("Semester V", v.courses, v.credits);
    const render = () => {
        const lateral = byId("student-type").value === "lateral";
        const courses = lateral ? [...vi.courses, ...vi.lateral_entry.additional_courses] : vi.courses;
        const second = semester("Semester VI", courses, lateral ? vi.lateral_entry.credits : vi.credits);
        const container = byId("semesters");
        second.open = container.lastElementChild?.open ?? false;
        container.replaceChildren(first, second);
    };
    byId("student-type").onchange = render;
    render();
}

byId("switch-mode").onclick = () => {
    registering = !registering;
    showError("");
    showSignIn();
};

byId("auth-form").onsubmit = async (event) => {
    event.preventDefault();
    showError("");
    const button = byId("continue");
    button.disabled = true;
    try {
        if (registering) {
            const mis = byId("mis-id").value.trim().toUpperCase();
            if (!misPattern.test(mis)) throw new Error("Enter your MIS ID to continue.");
            sessionStorage.setItem(pendingKey, mis);
        } else {
            sessionStorage.removeItem(pendingKey);
        }
        const { error } = await supabase.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: `${location.origin}/` }
        });
        if (error) throw error;
    } catch (error) {
        showError(error.message);
        button.disabled = false;
    }
};

byId("sign-out").onclick = async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
        showError("Could not sign out. Try again.");
        return;
    }
    sessionStorage.removeItem(pendingKey);
    location.replace("/");
};

async function initialize() {
    const config = await api("config");
    if (config.preview) {
        showSyllabus(await api("syllabus"), true);
        await initializeLibrary(() => api("library"));
        initializeAsk((question, subject_id) => api("ask", null, { question, subject_id }));
        return;
    }

    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm");
    supabase = createClient(config.supabase_url, config.publishable_key, {
        auth: { flowType: "pkce", detectSessionInUrl: false }
    });
    const query = new URLSearchParams(location.search);
    if (query.has("code") || query.has("error")) {
        history.replaceState(null, "", "/");
        if (query.has("error")) {
            sessionStorage.removeItem(pendingKey);
            showSignIn();
            throw new Error("Google sign-in was cancelled or failed. Try again.");
        }
        const { error } = await supabase.auth.exchangeCodeForSession(query.get("code"));
        if (error) {
            sessionStorage.removeItem(pendingKey);
            showSignIn();
            throw new Error("Google sign-in could not be completed. Try again.");
        }
    }

    const { data, error } = await supabase.auth.getSession();
    if (error) {
        showSignIn();
        throw new Error("Your session expired. Sign in again.");
    }
    if (!data.session) {
        showSignIn();
        return;
    }

    const profile = await api("profile", data.session);
    const pendingMis = sessionStorage.getItem(pendingKey);
    if (!profile?.mis_id) {
        try {
            if (!pendingMis) throw new Error("Enter your MIS ID to create your student account.");
            await api("profile", data.session, { mis_id: pendingMis });
        } catch (registrationError) {
            await supabase.auth.signOut({ scope: "local" });
            sessionStorage.removeItem(pendingKey);
            showSignIn();
            throw registrationError;
        }
    }
    sessionStorage.removeItem(pendingKey);
    showSyllabus(await api("syllabus", data.session), false);
    const contribute = initializeContributions(supabase, data.session.user.id);
    async function sessionForResources() {
        const { data: current, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !current.session) throw new Error("Sign in again to view resources.");
        return current.session;
    }
    async function openResource(path) {
        const { data: file, error: fileError } = await supabase.storage
            .from("study-resources").createSignedUrl(path, 120);
        if (fileError || !file) throw new Error("Could not open this PDF. Reload the library and try again.");
        location.assign(file.signedUrl);
    }
    const reloadLibrary = await initializeLibrary(async () => api("library", await sessionForResources()),
        openResource, contribute);
    initializeAsk(async (question, subject_id) => api("ask", await sessionForResources(), { question, subject_id }),
        openResource, contribute);
    if (await initializeOwnerEditor(supabase, reloadLibrary)) {
        initializeReviewQueue(supabase, reloadLibrary);
    }
}

initialize().catch((error) => showError(error.message));

