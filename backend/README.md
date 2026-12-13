# Student results portal

The portal is part of the existing Django REST Framework backend and React/Vite
frontend. It uses Django's built-in password hashing and server-side session
authentication. The database migration is applied by the existing container
startup command.

## Setup

1. Install backend dependencies and configure the existing PostgreSQL and
   Django environment variables in `backend/.env`:
   `cd backend && python -m pip install -r requirements.txt`.
2. Apply schema changes: `python manage.py migrate`.
3. Create an administrator if one does not already exist:
   `python manage.py createsuperuser`.
4. Start the existing frontend with `cd frontend && npm install && npm run dev`.
   Sign-in pages are `/student/login` for students and `/staff/login` for
   school staff. The staff portal sends each account to its role-based
   workspace: `/admin`, `/headmaster`, or `/teacher`.
5. In a local HTTP environment, leave `DJANGO_SECURE_COOKIES=False` (the
   default). For HTTPS deployments, set `DJANGO_SECURE_COOKIES=True`.

With Docker Compose, configure the existing environment files and run
`docker compose up --build`; the backend container applies migrations during
startup. The React frontend is served through the existing Nginx reverse
proxy.

The admin registers students in the dashboard. Each gets the next
`MB001`-style registration number and a generated temporary password unless
the admin enters one. The password is shown once after registration. Students
must change it at first sign-in.

## Staff roles and access

- An administrator retains full dashboard access at `/admin`. The legacy
  administrator sign-in at `/admin/login` remains available.
- To provision the first headmaster, sign in at `/django-admin/` with the
  superuser, create a user with staff status, and add the user to the
  **Headmaster** group (created by the migration). The headmaster's dedicated
  workspace is `/headmaster`, where the headmaster can manage students, open
  each student's full profile, filter the student directory by class and see
  per-class student counts, provision teacher accounts, and approve or reject
  class-access requests.
- Administrators and headmasters manage teacher accounts from **Staff access**.
  When creating a teacher, assign classes and the subjects taught in each class.
  Select a teacher's name to view their details and each assigned subject's
  average marks and result count for that class. Existing teachers without
  subject assignments can be updated from the same profile. The generated
  password is displayed once; provide it to the teacher securely. Teachers
  sign in at `/teacher/login` or `/staff/login` and enter the `/teacher`
  workspace.
- Teachers can view all school results, but result entry is restricted to
  their assigned classes. The headmaster assigns initial classes when creating
  the teacher account. Teachers may request another class from **Class access**;
  result entry for that class becomes available only after approval.
- In the staff **Results** view, choose a class and term to see student names.
  Select a name to open that student's subject marks, grades, average, and class
  position for the selected term.
- **Bulk Results** is available to administrators, headmasters, and teachers.
  Choose a class, term, and academic year, enter six distinct subject names,
  then enter all six marks for every active student in that class. The whole
  class submission is saved together; an existing result for any selected
  subject, term, and year prevents duplicate entry. Teacher class assignments
  are enforced by the API.
- Role checks are enforced by the backend APIs as well as the frontend routes.

The import template is available under **Import Excel**. It accepts `.xlsx`
and `.csv` files with `RegNo`, `Subject`, `Marks`, and `Term` columns. Rows
are checked against active students and existing results before import.
Teachers can also preview and import CSV results from **Import CSV results** in
their workspace. The API checks each row against the teacher's current class
assignments both during preview and confirmation.

Admins and headmasters can upload student and teacher photos while registering
their accounts. Staff can update their own profile photo in the workspace.
Account photos are stored privately and served only to the account owner,
administrators, and headmasters. The Docker Compose setup persists these
private photos separately from public media.

To show the Headmaster, Second Master, and Academic Master on the public About
page, open **School Content → School leaders** as an administrator or
headmaster, then add each person's name, biography, contact details, and photo.
Only configured profiles appear on the public page.

## Existing public examination documents

The existing public `/api/results/` endpoint continues to serve published
examination-document listings. Individual student marks are separate and are
available only through the authenticated `/api/portal/student/results/`
endpoint, which derives the student from the server-side session.
