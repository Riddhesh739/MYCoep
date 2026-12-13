# AI University Companion

The app covers student signup, the Third Year Computer Engineering syllabus, and a Semester V library with title search. The backend is C++17 with Drogon. The browser uses HTML, CSS, and JavaScript. Supabase handles Google authentication, student profiles, the resource catalog, and private PDF storage.

## Build and preview

Install a C++17 toolchain, CMake, and vcpkg. Set `VCPKG_ROOT` to your vcpkg folder. From the repository root in PowerShell:

```powershell
cmake -S . -B build "-DCMAKE_TOOLCHAIN_FILE=$env:VCPKG_ROOT/scripts/buildsystems/vcpkg.cmake"
cmake --build build --config Release
.\build\Release\university_companion.exe --preview
```

With a single-config generator, the binary is directly under `build/`. Keep the repository root as the working directory. Open `http://127.0.0.1:8080/`. Preview only listens on loopback and disables account creation. It needs no Supabase project.

If you use MSYS2 instead of vcpkg, run these commands from its UCRT64 shell:

```bash
pacman -S --needed mingw-w64-ucrt-x86_64-{gcc,cmake,ninja,drogon,libmariadbclient}
cmake -S . -B build/ucrt64 -G Ninja -DCMAKE_BUILD_TYPE=Release \
    -DDrogon_DIR="$(cygpath -m /ucrt64/lib/cmake/Drogon-shared)" \
    -DTrantor_DIR="$(cygpath -m /ucrt64/lib/cmake/Trantor-shared)"
cmake --build build/ucrt64
./build/ucrt64/university_companion.exe --preview
```

## Connect Google sign-in

1. Create a Supabase project and apply the numbered files in `supabase/` in order in its SQL Editor.
2. Create a Google OAuth **Web application** client. Add the Supabase callback URL shown on the Google provider settings page as a Google authorized redirect URI. Enter the Google client ID and secret in Supabase and enable the provider. Use only basic Google sign-in scopes. Disable Email and any other enabled authentication providers for this project.
3. In Supabase Auth URL Configuration, add `http://localhost:8080/` as an allowed redirect URL. For deployment, use the public HTTPS URL as the site URL and explicitly add it as an allowed redirect. Put a TLS reverse proxy in front of Drogon and keep port 8080 internal.
4. In PowerShell, set the project URL and the publishable key. The Google secret stays in Supabase.

```powershell
$env:SUPABASE_URL = "https://yourproject.supabase.co"
$env:SUPABASE_PUBLISHABLE_KEY = "sb_publishable_..."
.\build\Release\university_companion.exe
```

Open `http://localhost:8080/`. Register with an MIS ID, complete Google sign-in, then sign out and confirm that returning sign-in opens the syllabus without re-entering the MIS ID. Use a separate Google account to check duplicate MIS ID rejection.

## How the signup works

The browser holds the submitted MIS ID in session storage during the Google redirect and uses the PKCE flow. The C++ API validates the MIS ID and asks Supabase for the authenticated Google user's account ID. The profile insert uses that user's access token, so the database's row-level security policy applies. The syllabus API requires a profile. The database enforces one profile per account and one account per MIS ID. MIS IDs are self-reported.

The curriculum data is in `data/syllabus.json`. It contains the Semester V and VI curriculum tables and links to COEP's full 2025–26 syllabus PDF. The Semester VI selector includes the lateral-entry Discrete Structures course and credit total.

## Semester V library

The catalog starts with the three named Semester V core subjects in COEP's syllabus. Add the remaining subject names and actual PDFs when available. A published resource is a row in `public.resources` that points to a PDF object under the private `study-resources` bucket, for example `software-engineering/2025-endsem.pdf`. Set `kind` to `note` or `pyq`, and add the exam year and type for PYQs when known.

C++ serves the catalog through `GET /api/library`. The database only returns active subjects and published resources to registered students. The browser filters titles, displays updated notes first, groups PYQs by exam year, and requests a two-minute signed link to open a PDF. Preview shows the three subjects with empty resource lists.

## Owner editing

After your own account has registered with an MIS ID, copy its user UUID from Supabase Authentication. In the SQL Editor, add that verified account to the owner list:

```sql
insert into public.library_owners (user_id) values ('YOUR-AUTH-USER-UUID');
```

The **Edit page** control appears on the Semester V library. Add a subject or select an existing one to edit its name, course code, and order. Select a subject to add a PDF, change resource details, replace the file, or archive or restore an item. Saving a replacement publishes the new file path as one database update. Previous PDFs stay in private storage. The library's student view hides archived items, including every resource under an archived subject.

## Student submissions

**Help your classmates** opens a PDF submission form from an active subject. Students can see the status of their submissions there. In **Pending submissions**, the owner can open the PDF, adjust the title, subject, or exam details, and approve or decline. Approval updates the submission and publishes the resource in one database transaction. Pending and declined files remain private to their submitters and the owner.

## Ask AI

The Semester V library accepts questions such as “Software Engineering endsem PYQ from 2025.” The C++ matcher uses the approved catalog's titles, subject names and codes, resource types, and exam details. It handles common abbreviations and small typos, distinguishes exact from close matches, and can prefill a contribution for a missing resource. The matcher runs locally without a model API or PDF access.

## Hosted pilot

Deploy the repository as a Docker web service. The container listens on the host's `PORT` and serves the site and API from the same origin. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to the test project's values. Use `/api/config` as the health check. The app uses Supabase for persistent data and PDFs.

Add the deployed HTTPS origin with a trailing slash to Supabase Authentication's allowed redirect URLs and set it as the Site URL. Keep the existing localhost redirect for local tests. In Google Cloud's web OAuth client, add the deployed HTTPS origin without a trailing slash under Authorized JavaScript origins. The authorized Google callback remains the Supabase project's `/auth/v1/callback` URL.
