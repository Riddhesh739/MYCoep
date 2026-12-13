# 🎓 AI University Companion

**Your syllabus, study resources, previous-year question papers and academic assistance. All in one place.**

AI University Companion is a centralized academic platform designed for Computer Engineering students at COEP Technological University.

It simplifies our academic life by bringing curriculum information, study materials, previous-year question papers and intelligent resource discovery together on a single platform.

## 🌐 Live Website

### [Launch AI University Companion](https://mycoep-companion.onrender.com/)

Start exploring using your Google account and college MIS ID.

> The application is currently focused on Third Year Computer Engineering students, with Semester V and VI study resources and Semester curriculum information.

---

## 💡 Why AI University Companion?

Students like me often spend unnecessary time searching through WhatsApp groups, Google Drive folders, college websites and old conversations to find academic resources.

AI University Companion aims to solve this problem by providing a centralized, searchable and collaborative academic platform.

- Less time searching, more time studying.
- Centralized academic resources.
- Easy access to previous-year question papers.
- Student-driven resource contributions.
- Intelligent academic resource discovery.
- Organized and accessible curriculum information.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| 🔐 Google Authentication | Secure registration and login using Google accounts. |
| 🪪 Student Registration | Individual student profiles linked to unique MIS IDs. |
| 📚 University Syllabus | Access Third Year Computer Engineering curriculum information. |
| 📂 Digital Library | Find subject-wise notes and previous-year question papers. |
| 🔍 Instant Search | Search academic resources directly by title. |
| 🤖 Ask AI | Find resources using natural-language queries. |
| 📤 Student Contributions | Submit useful academic PDFs to help classmates. |
| 🛡️ Owner Dashboard | Manage subjects, resources and student submissions. |
| 🔒 Private Storage | Access protected PDFs through temporary signed URLs. |
| 🗃️ Resource Management | Organize, update, replace, archive and restore academic resources. |

---

## 🚀 Getting Started

You do not need to install any software to use the platform.

### 1. Visit the Website

Open:

**https://mycoep-companion.onrender.com/**

### 2. Create Your Account

- Enter your college MIS ID.
- Continue with Google.
- Complete the authentication process.

Your MIS ID is linked to your account, so you do not need to enter it again during future logins.

### 3. Explore Your Syllabus

Access the Third Year Computer Engineering curriculum, including:

- Semester V subjects.
- Semester VI subjects.
- Course codes.
- Credit information.
- Lateral-entry curriculum information.
- Official university syllabus PDF references.

### 4. Explore the Digital Library

Open the Semester V library to browse available academic resources.

Resources are organized by subject and category:

- Study notes.
- Previous-year question papers (PYQs).
- Examination year.
- Examination type.

Use the search bar to quickly locate a particular resource.

### 5. Ask AI

Instead of manually searching through every subject, describe the resource you need in natural language.

Example queries:

```text
Software Engineering endsem PYQ from 2025
```

```text
DBMS midsem question paper
```

```text
Operating Systems notes
```

```text
SE ESE 2025
```

The intelligent search system identifies relevant resources from the approved academic catalog.

If a resource is unavailable, the platform can help you initiate a contribution.

### 6. Help Your Classmates

Have useful notes or a previous-year question paper?

- Open the relevant subject.
- Select **Help your classmates**.
- Upload your PDF.
- Enter the required resource details.
- Submit it for review.

Once approved by the platform owner, your contribution becomes available to other registered students.

---

## 🛠️ Technology Stack

| Layer | Technology |
| Backend | C++17 |
| Web Framework | Drogon |
| Frontend | HTML5, CSS3, JavaScript |
| Database | PostgreSQL via Supabase |
| Authentication | Google OAuth 2.0 |
| Authentication Flow | PKCE |
| File Storage | Supabase Storage |
| Database Security | Row-Level Security (RLS) |
| Intelligent Search | Custom C++ resource-matching engine |
| Build System | CMake |
| Package Management | vcpkg / MSYS2 |
| Containerization | Docker |
| Deployment | Render |

### Why C++?

Unlike many web applications built using JavaScript or Python backends, AI University Companion uses modern C++ with the Drogon framework.

This project demonstrates the practical application of C++ beyond traditional competitive programming and desktop applications, including:

- Backend web development.
- REST API development.
- HTTP request handling.
- Authentication workflows.
- Database integration.
- Search algorithms.
- Cloud deployment.
- Secure resource management.

---

## 🏗️ System Architecture

```text
+-----------------------------------------+
|                 STUDENT                 |
|            Web Browser / Device         |
+--------------------+--------------------+
                     |
                     | HTTPS
                     v
+-----------------------------------------+
|              FRONTEND                   |
|         HTML + CSS + JavaScript         |
|                                         |
|  Syllabus | Library | Search | Upload   |
+--------------------+--------------------+
                     |
                     | REST API
                     v
+-----------------------------------------+
|             C++17 BACKEND               |
|             Drogon Framework            |
|                                         |
|  Authentication Validation              |
|  Student Profile Management             |
|  Curriculum API                         |
|  Library Management                      |
|  Intelligent Resource Matcher           |
|  Submission Management                   |
+--------------------+--------------------+
                     |
                     | Supabase API
                     v
+-----------------------------------------+
|                SUPABASE                 |
|                                         |
|  +-----------------------------------+  |
|  | Google Authentication             |  |
|  +-----------------------------------+  |
|                                         |
|  +-----------------------------------+  |
|  | PostgreSQL Database               |  |
|  | Profiles, Subjects, Resources     |  |
|  | Owners and Student Submissions    |  |
|  +-----------------------------------+  |
|                                         |
|  +-----------------------------------+  |
|  | Private PDF Storage               |  |
|  | Temporary Signed URLs             |  |
|  +-----------------------------------+  |
+-----------------------------------------+
```

The frontend and backend are served from the same origin. Supabase provides persistent database storage, authentication and protected academic files.

---

## 🤖 How Ask AI Works

The current version uses a custom intelligent resource-matching engine implemented in C++.

It analyzes natural-language queries using information such as:

- Subject names.
- Subject abbreviations.
- Course codes.
- Resource titles.
- Examination years.
- Examination types.
- Common spelling mistakes.
- Resource categories.

### Example Workflow

```text
User Query
    |
    v
"SE endsem PYQ 2025"
    |
    v
+-----------------------------+
| Query Analysis              |
| Subject: Software Engg.     |
| Type: Previous Year Paper   |
| Exam: End Semester          |
| Year: 2025                  |
+--------------+--------------+
               |
               v
+-----------------------------+
| Approved Resource Catalog   |
| Matching and Ranking        |
+--------------+--------------+
               |
               v
        Resource Found?
          /         \
        Yes          No
         |            |
         v            v
   Display Match    Suggest a
   and PDF Link     Contribution
```

### Current Capabilities

- Natural-language resource discovery.
- Abbreviation recognition.
- Basic typo tolerance.
- Exact and close-match identification.
- Missing-resource contribution assistance.
- Local processing without external AI API costs.

The current implementation does not use an external LLM, vector database or PDF-content analysis. It searches approved resource metadata rather than generating academic answers.

---

## 🔐 Authentication and Security

The application uses Google OAuth through Supabase to authenticate users.

### Authentication Flow

```text
Student enters MIS ID
          |
          v
Google Authentication
          |
          v
Supabase Auth
          |
          v
C++ Backend validates account
          |
          v
Student Profile Verification
          |
          v
Access University Companion
```

### Security Features

- Google OAuth authentication.
- PKCE authentication flow.
- Server-side account validation.
- Unique MIS ID enforcement.
- One student profile per authenticated account.
- Database Row-Level Security.
- Private PDF storage.
- Temporary signed PDF URLs valid for two minutes.
- Owner-restricted resource management.
- Approval-based resource publishing.
- HTTPS support in production.

**Note:** MIS IDs are self-reported. The current system does not independently verify student enrollment against official university records.

---

## 📚 Digital Library

The library is designed to organize academic resources systematically rather than relying on scattered file-sharing links.

```text
Semester V Library
|
+-- Database Management Systems
|   +-- Study Notes
|   +-- Previous Year Papers
|
+-- Operating Systems
|   +-- Study Notes
|   +-- Previous Year Papers
|
+-- Software Engineering
|   +-- Study Notes
|   +-- Previous Year Papers
|
+-- Additional Subjects
    +-- Added through Owner Dashboard
```

Updated notes are displayed first, while previous-year papers are grouped by examination year.

The resource catalog is expandable, allowing new subjects and study materials to be added without rebuilding the application.

Resource availability depends on published uploads and approved student contributions.

---

## 👥 User Roles

### Student

Registered students can:

- Access curriculum information.
- Browse academic resources.
- Search for notes and question papers.
- Use intelligent resource discovery.
- Open available PDFs.
- Submit academic resources.
- Track submission status.

### Owner / Administrator

Authorized owners can:

- Add and edit subjects.
- Manage course codes and display order.
- Upload academic resources.
- Replace existing PDFs.
- Edit resource metadata.
- Archive and restore resources.
- Review student submissions.
- Approve or decline contributions.

Archived resources are hidden from the student-facing library.

---

## 📤 Student Contribution Workflow

```text
Student Uploads PDF
         |
         v
+---------------------+
| Pending Submission  |
+----------+----------+
           |
           v
     Owner Reviews
       /        \
      /          \
  Approved      Declined
     |              |
     v              v
 Published       Remains
 in Library      Private
     |
     v
 Available to
 Registered Students
```

Approval publishes the resource and updates the submission status within a single database transaction.

Pending and declined submissions remain private to their submitters and authorized owners.

---

## 💻 Run Locally

Developers can run the application locally in preview mode without creating a Supabase project.

### Prerequisites

- C++17-compatible compiler.
- CMake.
- Git.
- vcpkg or MSYS2.
- Drogon framework.

### Option 1: Windows with vcpkg

Set the `VCPKG_ROOT` environment variable to your vcpkg installation directory.

From the repository root, run:

```powershell
cmake -S . -B build "-DCMAKE_TOOLCHAIN_FILE=$env:VCPKG_ROOT/scripts/buildsystems/vcpkg.cmake"

cmake --build build --config Release

.\build\Release\university_companion.exe --preview
```

Open your browser at:

```text
http://127.0.0.1:8080/
```

With a single-config generator, the executable is located directly inside the `build/` directory.

Keep the repository root as the working directory.

### Option 2: Windows with MSYS2

Run the following commands from the MSYS2 UCRT64 shell:

```bash
pacman -S --needed mingw-w64-ucrt-x86_64-{gcc,cmake,ninja,drogon,libmariadbclient}

cmake -S . -B build/ucrt64 -G Ninja \
    -DCMAKE_BUILD_TYPE=Release \
    -DDrogon_DIR="$(cygpath -m /ucrt64/lib/cmake/Drogon-shared)" \
    -DTrantor_DIR="$(cygpath -m /ucrt64/lib/cmake/Trantor-shared)"

cmake --build build/ucrt64

./build/ucrt64/university_companion.exe --preview
```

### Preview Mode

Preview mode allows developers to explore the application without configuring authentication or cloud services.

- No Supabase project required.
- Account creation disabled.
- Localhost-only access.
- Curriculum preview.
- Sample subject catalog with empty resource lists.

---

## ⚙️ Supabase Configuration

To enable full authentication, database and storage functionality:

### Step 1: Create a Supabase Project

Create a new Supabase project and execute the numbered SQL files located in the `supabase/` directory in order.

These files configure the required database structures and security policies.

### Step 2: Configure Google OAuth

1. Create a Google OAuth Web Application client.
2. Copy the callback URL from the Supabase Google provider settings.
3. Add it as an authorized redirect URI in Google Cloud.
4. Enter the Google client ID and client secret in Supabase.
5. Enable Google authentication.
6. Disable other authentication providers.

Use only basic Google sign-in scopes.

### Step 3: Configure Redirect URLs

Add the following URL to the allowed redirect URLs in Supabase:

```text
http://localhost:8080/
```

For production, configure your deployed HTTPS URL as the Site URL and add it to the allowed redirect URLs.

### Step 4: Configure Environment Variables

In PowerShell:

```powershell
$env:SUPABASE_URL = "https://yourproject.supabase.co"

$env:SUPABASE_PUBLISHABLE_KEY = "sb_publishable_..."
```

Start the application:

```powershell
.\build\Release\university_companion.exe
```

Open:

```text
http://localhost:8080/
```

Keep the Google client secret inside Supabase. Never commit credentials or privileged keys to the repository.

### Step 5: Test Authentication

Verify that:

- A new user can register using Google and an MIS ID.
- Returning users can sign in without re-entering their MIS ID.
- Duplicate MIS IDs are rejected.
- Registered users can access the library.

---

## 🛡️ Configure Owner Access

Register your own account through the application first.

Copy your authenticated user UUID from Supabase Authentication and execute:

```sql
insert into public.library_owners (user_id)
values ('YOUR-AUTH-USER-UUID');
```

The **Edit page** control becomes available to the authorized owner in the Semester V library.

Owner access should only be assigned to trusted accounts.

---

## 📁 Resource Storage

Academic PDFs are stored inside the private Supabase bucket:

```text
study-resources
```

Example object path:

```text
software-engineering/2025-endsem.pdf
```

Published resources are represented by records in:

```sql
public.resources
```

Resource metadata includes information such as:

- Subject.
- Resource title.
- Resource type (`note` or `pyq`).
- PDF object path.
- Examination year.
- Examination type.
- Publication status.

Replacing a PDF updates the published file reference while retaining previous files in private storage.

---

## 🔌 API Overview

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/config` | GET | Application configuration and deployment health check. |
| `/api/library` | GET | Retrieve the approved academic resource catalog. |

The backend also handles student profile validation, syllabus access, resource management, signed PDF access and submission workflows.

---

## 📂 Important Project Files

```text
AI University Companion/
|
+-- data/
|   +-- syllabus.json
|
+-- supabase/
|   +-- Numbered SQL configuration files
|
+-- CMakeLists.txt
|
+-- README.md
```

The syllabus JSON file contains Semester V and VI curriculum information and references to COEP's official syllabus PDF.

The Supabase directory contains the database configuration required for authentication, resource management and student contributions.

---

## ☁️ Deployment

The application is designed to be deployed as a Docker-based web service.

### Current Deployment

```text
https://mycoep-companion.onrender.com/
```

### Deployment Architecture

```text
Student Browser
       |
       | HTTPS
       v
+----------------------+
| Render Web Service   |
| Docker Container     |
| C++ Drogon Backend   |
| Frontend             |
+----------+-----------+
           |
           v
+----------------------+
| Supabase Cloud       |
| Authentication       |
| PostgreSQL Database  |
| Private PDF Storage  |
+----------------------+
```

### Deployment Configuration

Set the following environment variables on the hosting platform:

```text
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
```

The container listens on the hosting platform's assigned `PORT`.

Configure the health check endpoint:

```text
/api/config
```

### Production OAuth Configuration

In Supabase, configure the Site URL and allowed redirect URL:

```text
https://mycoep-companion.onrender.com/
```

In Google Cloud, configure the authorized JavaScript origin without a trailing slash:

```text
https://mycoep-companion.onrender.com
```

The authorized Google callback remains the Supabase project's `/auth/v1/callback` URL.

For self-hosted production deployments, use a TLS reverse proxy and keep Drogon's internal port protected.

---

## 🚧 Current Availability & Future Expansion

AI University Companion is currently designed exclusively for **Third Year (TY) Computer Science and Engineering students at COEP Technological University**.

The platform currently supports:
- Semester V and VI curriculum information.
- Semester V academic resource library.
- Study notes and previous-year question papers.
- Intelligent resource discovery.
- Student contributions.

The project is under active development, and I am continuously working to expand its capabilities to support:

- First Year (FY), Second Year (SY) and Final Year (B.Tech) students.
- All academic semesters.
- Multiple engineering branches and departments.
- A larger collection of academic resources.
- More advanced AI-powered academic assistance.

### 🎯 Long-Term Vision

To build a unified academic companion for every COEP student, regardless of their academic year or engineering branch.

This is just the beginning. As the platform grows, student feedback and contributions will play an important role in shaping its future.

**Currently built for TY CSE. Envisioned for the entire COEP community.**

These features represent future development opportunities and are not part of the current implementation.

---

## 🤝 Contributing

Contributions are welcome from students, developers and anyone interested in improving academic accessibility.

You can contribute by:

- Uploading useful academic resources through the website.
- Reporting bugs.
- Suggesting new features.
- Improving the user interface.
- Optimizing backend performance.
- Improving resource-matching algorithms.
- Expanding academic curriculum coverage.
- Improving documentation.

For code contributions:

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Test the application locally.
5. Submit a pull request describing your changes.

Only upload academic resources that you have permission to distribute.

---

## ⚠️ Project Disclaimer

AI University Companion is an independent student-focused academic project.

It is not an official COEP Technological University platform. Students should refer to official university publications for authoritative curriculum information, examination schedules and academic regulations.

The platform is currently in its pilot stage, and academic resource availability may vary.

---

## 👨‍💻 Developer

**Riddhesh K Randive**
B.Tech Computer Science and Engineering  
COEP Technological University, Pune

Built with the goal of making academic resources more accessible, organized and useful for students while exploring modern C++ backend development, cloud infrastructure and intelligent search systems.

---

## ⭐ Support the Project

If AI University Companion helps you with your academic preparation:

- Star this repository.
- Share the platform with your classmates.
- Contribute useful study resources.
- Suggest improvements.

Every contribution helps build a better academic ecosystem for students.

---

### 🎓 Built by a student, for students.

**One platform. Less searching. More learning.**