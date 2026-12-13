from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from rest_framework.test import APIClient
from PIL import Image

from .models import (
    Event,
    SchoolLeader,
    SchoolInfo,
    Student,
    StudentResult,
    TeacherClassAccessRequest,
    TeacherClassAssignment,
    TeacherClassSubjectAssignment,
    UserProfile,
)


User = get_user_model()


def portrait_upload(filename="portrait.png"):
    image = Image.new("RGB", (4, 4), color=(100, 40, 70))
    content = BytesIO()
    image.save(content, format="PNG")
    return SimpleUploadedFile(filename, content.getvalue(), content_type="image/png")


class StudentResultsPortalTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            username="schooladmin", password="Admin-password-8", is_staff=True
        )
        self.student_user = User.objects.create_user(
            username="MB001", password="Student-password-8"
        )
        self.student = Student.objects.create(
            user=self.student_user,
            registration_number="MB001",
            full_name="Amina Mushi",
            student_class="Form 2",
            phone="+255700111222",
            email="amina@example.com",
            father_name="Musa Mushi",
            father_phone="+255700111223",
            mother_name="Rehema Mushi",
            mother_phone="+255700111224",
            home_address="Mabamba village",
            region="Mbeya",
            district="Rungwe",
            must_change_password=False,
        )
        self.other_user = User.objects.create_user(
            username="MB002", password="Student-password-9"
        )
        self.other_student = Student.objects.create(
            user=self.other_user,
            registration_number="MB002",
            full_name="Neema Mushi",
            student_class="Form 2",
            must_change_password=False,
        )
        StudentResult.objects.create(
            student=self.student,
            subject="Mathematics",
            marks=82,
            term="Term 1",
            student_class="Form 2",
        )
        StudentResult.objects.create(
            student=self.other_student,
            subject="Biology",
            marks=91,
            term="Term 1",
            student_class="Form 2",
        )

    def test_student_login_normalizes_name_and_registration_number(self):
        response = self.client.post(
            "/api/portal/login/",
            {"identifier": "  aMiNa   mUsHi ", "password": "Student-password-8"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["registration_number"], "MB001")

        self.client.post("/api/portal/logout/", {}, format="json")
        response = self.client.post(
            "/api/portal/login/",
            {"identifier": "mb001", "password": "Student-password-8"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["role"], "student")

    def test_duplicate_names_must_use_registration_number(self):
        duplicate_user = User.objects.create_user(
            username="MB003", password="Student-password-10"
        )
        Student.objects.create(
            user=duplicate_user,
            registration_number="MB003",
            full_name="Amina Mushi",
        )
        response = self.client.post(
            "/api/portal/login/",
            {"identifier": "Amina Mushi", "password": "Student-password-8"},
            format="json",
        )
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["code"], "ambiguous_name")

    def test_student_results_are_scoped_to_the_authenticated_student(self):
        current_year = StudentResult.objects.get(student=self.student).academic_year
        StudentResult.objects.create(
            student=self.other_student,
            subject="History",
            marks=100,
            term="Term 1",
            academic_year=current_year - 1,
            student_class="Form 1",
        )
        self.client.force_authenticate(user=self.student_user)
        response = self.client.get("/api/portal/student/results/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(response.data["results"][0]["subject"], "Mathematics")
        self.assertNotIn("Biology", str(response.data))
        self.assertEqual(response.data["overall_position"], 2)
        self.assertEqual(response.data["class_size"], 2)
        term_positions = response.data["term_positions"]
        self.assertEqual(len(term_positions), 1)
        self.assertEqual(term_positions[0]["term"], "Term 1")
        self.assertEqual(term_positions[0]["position"], 2)
        class_positions = response.data["class_positions"]
        self.assertEqual(class_positions[0]["student_class"], "Form 2")
        self.assertEqual(class_positions[0]["academic_year"], current_year)
        self.assertEqual(class_positions[0]["position"], 2)
        self.assertEqual(class_positions[0]["class_size"], 2)
        self.assertEqual(response.data["profile"]["father_name"], "Musa Mushi")
        self.assertEqual(response.data["profile"]["home_address"], "Mabamba village")
        self.assertNotIn("Neema Mushi", str(response.data))

    def test_result_class_is_the_class_when_marks_were_recorded(self):
        self.student.student_class = "Form 3"
        self.student.save()
        self.client.force_authenticate(user=self.student_user)

        response = self.client.get("/api/portal/student/results/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["student"]["student_class"], "Form 3")
        self.assertEqual(response.data["results"][0]["student_class"], "Form 2")

    def test_student_cannot_access_admin_student_api(self):
        self.client.force_authenticate(user=self.student_user)
        response = self.client.get("/api/portal/students/")
        self.assertEqual(response.status_code, 403)

    def test_school_content_api_is_admin_only(self):
        self.client.force_authenticate(user=self.student_user)
        response = self.client.get("/api/portal/content/events/")
        self.assertEqual(response.status_code, 403)

    def test_teacher_can_view_school_results_but_only_add_assigned_class_results(self):
        teacher_group, _ = Group.objects.get_or_create(name="Teacher")
        teacher = User.objects.create_user(
            username="teacher1", password="Teacher-password-8"
        )
        teacher.groups.add(teacher_group)
        TeacherClassAssignment.objects.create(
            teacher=teacher, student_class="Form 2"
        )
        self.client.force_authenticate(user=teacher)

        dashboard = self.client.get("/api/portal/teacher/dashboard/")
        self.assertEqual(dashboard.status_code, 200)
        self.assertEqual(len(dashboard.data["results"]), 2)

        allowed = self.client.post(
            "/api/portal/teacher/results/",
            {
                "registration_number": "MB001",
                "subject": "Physics",
                "marks": 78,
                "term": "Term 2",
            },
            format="json",
        )
        self.assertEqual(allowed.status_code, 201)
        self.assertEqual(allowed.data["student_class"], "Form 2")
        self.client.post("/api/portal/logout/", {}, format="json")
        login = self.client.post(
            "/api/portal/login/",
            {"identifier": "teacher1", "password": "Teacher-password-8"},
            format="json",
        )
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.data["role"], "teacher")

        self.other_student.student_class = "Form 3"
        self.other_student.save()
        self.client.force_authenticate(user=teacher)
        denied = self.client.post(
            "/api/portal/teacher/results/",
            {
                "registration_number": "MB002",
                "subject": "Physics",
                "marks": 78,
                "term": "Term 2",
            },
            format="json",
        )
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(self.client.get("/api/portal/students/").status_code, 403)

    def test_bulk_results_create_six_subjects_for_every_active_class_student(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            "student_class": "Form 2",
            "term": "Term 2",
            "academic_year": 2026,
            "subjects": [
                "Mathematics", "English", "Kiswahili",
                "Science", "History", "Geography",
            ],
            "students": [
                {
                    "registration_number": student.registration_number,
                    "marks": [80, 81, 82, 83, 84, 85],
                }
                for student in (self.student, self.other_student)
            ],
        }

        response = self.client.post(
            "/api/portal/results/bulk/", payload, format="json"
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["created_count"], 12)
        self.assertEqual(response.data["student_count"], 2)
        self.assertEqual(
            StudentResult.objects.filter(
                student__in=(self.student, self.other_student),
                term="Term 2",
                academic_year=2026,
            ).count(),
            12,
        )

    def test_headmaster_can_load_classes_for_bulk_results(self):
        headmaster_group, _ = Group.objects.get_or_create(name="Headmaster")
        headmaster = User.objects.create_user(username="bulkheadmaster")
        headmaster.groups.add(headmaster_group)
        headmaster_client = APIClient()
        headmaster_client.force_authenticate(user=headmaster)

        response = headmaster_client.get("/api/portal/results/bulk/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["classes"], ["Form 2"])

    def test_bulk_results_options_include_recorded_and_assigned_subjects(self):
        assignment = TeacherClassAssignment.objects.create(
            teacher=self.admin,
            student_class="Form 2",
        )
        TeacherClassSubjectAssignment.objects.create(
            class_assignment=assignment,
            subject="Computer Studies",
        )
        self.client.force_authenticate(user=self.admin)

        response = self.client.get("/api/portal/results/bulk/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data["subjects"],
            ["Biology", "Computer Studies", "Mathematics"],
        )

    def test_bulk_results_reject_incomplete_or_invalid_submission_atomically(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            "student_class": "Form 2",
            "term": "Term 2",
            "academic_year": 2026,
            "subjects": [
                "Mathematics", "English", "Kiswahili",
                "Science", "History", "Geography",
            ],
            "students": [
                {
                    "registration_number": student.registration_number,
                    "marks": [80, 81, 82, 83, 84, 85],
                }
                for student in (self.student, self.other_student)
            ],
        }
        original_count = StudentResult.objects.count()

        incomplete = self.client.post(
            "/api/portal/results/bulk/",
            {**payload, "students": payload["students"][:1]},
            format="json",
        )
        invalid_marks = self.client.post(
            "/api/portal/results/bulk/",
            {
                **payload,
                "students": [
                    {**payload["students"][0], "marks": [80, 81, 82, 83, 84, 101]},
                    payload["students"][1],
                ],
            },
            format="json",
        )

        self.assertEqual(incomplete.status_code, 400)
        self.assertEqual(invalid_marks.status_code, 400)
        self.assertEqual(StudentResult.objects.count(), original_count)

    def test_bulk_results_reject_existing_results_and_restrict_teacher_classes(self):
        self.client.force_authenticate(user=self.admin)
        duplicate_payload = {
            "student_class": "Form 2",
            "term": "Term 1",
            "academic_year": StudentResult.objects.get(
                student=self.student
            ).academic_year,
            "subjects": [
                "Mathematics", "English", "Kiswahili",
                "Science", "History", "Geography",
            ],
            "students": [
                {
                    "registration_number": student.registration_number,
                    "marks": [80, 81, 82, 83, 84, 85],
                }
                for student in (self.student, self.other_student)
            ],
        }
        duplicate = self.client.post(
            "/api/portal/results/bulk/", duplicate_payload, format="json"
        )
        self.assertEqual(duplicate.status_code, 409)

        teacher_group, _ = Group.objects.get_or_create(name="Teacher")
        teacher = User.objects.create_user(username="bulkteacher")
        teacher.groups.add(teacher_group)
        TeacherClassAssignment.objects.create(
            teacher=teacher, student_class="Form 2"
        )
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=teacher)
        classes = teacher_client.get("/api/portal/results/bulk/")
        forbidden_roster = teacher_client.get(
            "/api/portal/results/bulk/", {"class": "Form 3"}
        )
        forbidden_save = teacher_client.post(
            "/api/portal/results/bulk/",
            {**duplicate_payload, "student_class": "Form 3"},
            format="json",
        )

        self.assertEqual(classes.status_code, 200)
        self.assertEqual(classes.data["classes"], ["Form 2"])
        self.assertEqual(forbidden_roster.status_code, 403)
        self.assertEqual(forbidden_save.status_code, 403)

    def test_headmaster_can_create_teacher_and_approve_class_access(self):
        headmaster_group, _ = Group.objects.get_or_create(name="Headmaster")
        teacher_group, _ = Group.objects.get_or_create(name="Teacher")
        headmaster = User.objects.create_user(
            username="headteacher", password="Headmaster-password-8"
        )
        headmaster.groups.add(headmaster_group)
        self.client.force_authenticate(user=headmaster)
        login = self.client.post(
            "/api/portal/login/",
            {"identifier": "headteacher", "password": "Headmaster-password-8"},
            format="json",
        )
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.data["role"], "headmaster")
        self.assertEqual(self.client.get("/api/portal/students/").status_code, 200)

        created = self.client.post(
            "/api/portal/headmaster/teachers/",
            {
                "username": "teacher3",
                "full_name": "Teacher Three",
                "assigned_classes": ["Form 2"],
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        teacher = User.objects.get(username="teacher3")
        self.assertTrue(teacher.groups.filter(pk=teacher_group.pk).exists())
        self.assertTrue(teacher.check_password(created.data["temporary_password"]))
        self.assertTrue(
            TeacherClassAssignment.objects.filter(
                teacher=teacher, student_class="Form 2"
            ).exists()
        )

        self.other_student.student_class = "Form 3"
        self.other_student.save()
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=teacher)
        access_request = teacher_client.post(
            "/api/portal/teacher/access-requests/",
            {"student_class": "Form 3"},
            format="json",
        )
        self.assertEqual(access_request.status_code, 201)
        self.assertTrue(
            TeacherClassAccessRequest.objects.filter(
                teacher=teacher, student_class="Form 3", status="pending"
            ).exists()
        )

        approved = self.client.patch(
            "/api/portal/headmaster/access-requests/",
            {"id": access_request.data["id"], "status": "approved"},
            format="json",
        )
        self.assertEqual(approved.status_code, 200)
        self.assertTrue(
            TeacherClassAssignment.objects.filter(
                teacher=teacher, student_class="Form 3"
            ).exists()
        )

    def test_teacher_registration_errors_identify_the_invalid_field(self):
        headmaster_group, _ = Group.objects.get_or_create(name="Headmaster")
        headmaster = User.objects.create_user(username="validationhead")
        headmaster.groups.add(headmaster_group)
        self.client.force_authenticate(user=headmaster)

        missing_username = self.client.post(
            "/api/portal/headmaster/teachers/",
            {"full_name": "Teacher Name"},
            format="json",
        )
        self.assertEqual(missing_username.status_code, 400)
        self.assertEqual(missing_username.data["field"], "username")

        invalid_username = self.client.post(
            "/api/portal/headmaster/teachers/",
            {"username": {"invalid": "type"}, "full_name": "Teacher Name"},
            format="json",
        )
        self.assertEqual(invalid_username.status_code, 400)
        self.assertEqual(invalid_username.data["field"], "username")

    def test_headmaster_can_register_teacher_with_profile_photo(self):
        headmaster_group, _ = Group.objects.get_or_create(name="Headmaster")
        headmaster = User.objects.create_user(username="photoheadmaster")
        headmaster.groups.add(headmaster_group)
        self.client.force_authenticate(user=headmaster)
        response = self.client.post(
            "/api/portal/headmaster/teachers/",
            {
                "username": "phototeacher",
                "full_name": "Photo Teacher",
                "assigned_classes": "Form 2",
                "profile_photo": portrait_upload(),
            },
            format="multipart",
        )
        self.assertEqual(response.status_code, 201)
        teacher = User.objects.get(username="phototeacher")
        self.assertTrue(response.data["profile_photo_url"])
        profile = UserProfile.objects.get(user=teacher)
        self.addCleanup(profile.photo.delete, save=False)

    def test_teacher_profiles_report_and_update_subject_performance_by_class(self):
        headmaster_group, _ = Group.objects.get_or_create(name="Headmaster")
        headmaster = User.objects.create_user(username="reportheadmaster")
        headmaster.groups.add(headmaster_group)
        self.client.force_authenticate(user=headmaster)
        outside_class_user = User.objects.create_user(username="MB003")
        outside_class_student = Student.objects.create(
            user=outside_class_user,
            registration_number="MB003",
            full_name="Outside Class Student",
            student_class="Form 3",
            must_change_password=False,
        )
        StudentResult.objects.create(
            student=outside_class_student,
            subject="Mathematics",
            marks=10,
            term="Term 1",
            student_class="Form 3",
        )

        created = self.client.post(
            "/api/portal/headmaster/teachers/",
            {
                "username": "reportteacher",
                "full_name": "Report Teacher",
                "assigned_classes": ["Form 2"],
                "class_subjects": [
                    {
                        "student_class": "Form 2",
                        "subjects": ["Mathematics", "Biology"],
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(created.status_code, 201)
        assignment = created.data["class_assignments"][0]
        self.assertEqual(assignment["student_class"], "Form 2")
        self.assertEqual(
            {
                subject["subject"]: (
                    subject["average_marks"],
                    subject["result_count"],
                )
                for subject in assignment["subjects"]
            },
            {"Biology": (91.0, 1), "Mathematics": (82.0, 1)},
        )
        teacher_list = self.client.get("/api/portal/headmaster/teachers/")
        self.assertEqual(teacher_list.status_code, 200)
        listed_teacher = next(
            teacher
            for teacher in teacher_list.data
            if teacher["id"] == created.data["id"]
        )
        self.assertEqual(
            listed_teacher["class_assignments"][0]["student_class"],
            "Form 2",
        )

        updated = self.client.patch(
            "/api/portal/headmaster/teachers/",
            {
                "id": created.data["id"],
                "class_subjects": [
                    {
                        "student_class": "Form 2",
                        "subjects": ["Mathematics", "English"],
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(
            [subject["subject"] for subject in updated.data["class_assignments"][0]["subjects"]],
            ["English", "Mathematics"],
        )
        self.assertEqual(
            TeacherClassSubjectAssignment.objects.filter(
                class_assignment__teacher__username="reportteacher"
            ).count(),
            2,
        )
        english = updated.data["class_assignments"][0]["subjects"][0]
        self.assertEqual(english["average_marks"], None)
        self.assertEqual(english["result_count"], 0)

        invalid_update = self.client.patch(
            "/api/portal/headmaster/teachers/",
            {
                "id": created.data["id"],
                "class_subjects": [
                    {
                        "student_class": "Form 2",
                        "subjects": ["Mathematics", "mathematics"],
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(invalid_update.status_code, 400)
        self.assertEqual(
            TeacherClassSubjectAssignment.objects.filter(
                class_assignment__teacher__username="reportteacher",
                subject__iexact="Mathematics",
            ).count(),
            1,
        )

    def test_admin_can_manage_school_content_from_portal_api(self):
        self.client.force_authenticate(user=self.admin)
        info = self.client.post(
            "/api/portal/content/school-info/",
            {"name": "Mabamba School", "motto": "Learn and lead"},
            format="json",
        )
        self.assertEqual(info.status_code, 201)
        self.assertEqual(SchoolInfo.objects.get().name, "Mabamba School")

        leader = self.client.post(
            "/api/portal/content/leaders/",
            {
                "role": "headmaster",
                "full_name": "School Head",
                "phone": "+255700111000",
                "email": "head@example.com",
                "biography": "Supports teaching and learning.",
                "photo": portrait_upload(),
            },
            format="multipart",
        )
        self.assertEqual(leader.status_code, 201)
        saved_leader = SchoolLeader.objects.get(role="headmaster")
        self.addCleanup(saved_leader.photo.delete, save=False)
        public_leaders = APIClient().get("/api/school-leaders/")
        self.assertEqual(public_leaders.status_code, 200)
        self.assertEqual(public_leaders.data[0]["full_name"], "School Head")
        self.assertEqual(public_leaders.data[0]["role_label"], "Headmaster")
        self.assertIn("photo", public_leaders.data[0])

        event = self.client.post(
            "/api/portal/content/events/",
            {
                "title": "Open Day",
                "event_date": "2026-12-20",
                "summary": "Visit our school",
                "is_published": True,
            },
            format="json",
        )
        self.assertEqual(event.status_code, 201)
        self.assertEqual(Event.objects.get().title, "Open Day")

        update = self.client.patch(
            f"/api/portal/content/events/{event.data['id']}/",
            {"is_published": False},
            format="json",
        )
        self.assertEqual(update.status_code, 200)
        self.assertFalse(Event.objects.get().is_published)

    def test_legacy_admin_url_redirects_to_the_single_dashboard(self):
        response = self.client.get("/kuku/")
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response["Location"], "/admin")

    def test_django_admin_is_mounted_for_initial_staff_setup(self):
        response = self.client.get("/django-admin/")
        self.assertEqual(response.status_code, 302)
        self.assertIn("/django-admin/login/", response["Location"])

    def test_admin_result_entry_validates_marks_and_calculates_grade(self):
        self.client.force_authenticate(user=self.admin)
        invalid = self.client.post(
            "/api/portal/results/",
            {
                "registration_number": "mb001",
                "subject": "Chemistry",
                "marks": 101,
                "term": "Term 2",
            },
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        valid = self.client.post(
            "/api/portal/results/",
            {
                "registration_number": "mb001",
                "subject": "Chemistry",
                "marks": 75,
                "term": "Term 2",
            },
            format="json",
        )
        self.assertEqual(valid.status_code, 201)
        self.assertEqual(valid.data["grade"], "B")
        self.assertEqual(valid.data["student_class"], "Form 2")
        self.assertEqual(valid.data["academic_year"], StudentResult.objects.get(
            student=self.student, subject="Chemistry"
        ).academic_year)

    def test_same_subject_and_term_can_be_saved_for_different_years_only(self):
        self.client.force_authenticate(user=self.admin)
        payload = {
            "registration_number": "MB001",
            "subject": "Chemistry",
            "marks": 75,
            "term": "Term 2",
            "academic_year": 2025,
        }
        first = self.client.post("/api/portal/results/", payload, format="json")
        second = self.client.post(
            "/api/portal/results/",
            {**payload, "academic_year": 2026},
            format="json",
        )
        duplicate = self.client.post(
            "/api/portal/results/",
            {**payload, "academic_year": 2026, "marks": 80},
            format="json",
        )

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)
        self.assertEqual(duplicate.status_code, 400)

    def test_admin_registration_generates_number_and_hashed_temporary_password(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.post(
            "/api/portal/students/",
            {
                "full_name": "  Zawadi   Juma ",
                "class": "Form 2",
                "father_name": "Juma  Musa",
                "father_phone": "+255700000001",
                "mother_name": "Asha Juma",
                "mother_phone": "+255700000002",
                "region": "Mbeya",
                "district": "Rungwe",
                "ward_or_village": "Mabamba",
                "home_address": "Mabamba Street",
                "kin1_name": "Samwel Juma",
                "kin1_relationship": "Brother",
                "kin1_phone": "+255700000003",
                "kin1_email": "samwel@example.com",
                "kin2_name": "Grace Juma",
                "kin2_relationship": "Aunt",
                "kin2_phone": "+255700000004",
                "kin2_email": "grace@example.com",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertRegex(response.data["registration_number"], r"^MB\d{3,}$")
        self.assertTrue(response.data["must_change_password"])
        created = Student.objects.get(pk=response.data["id"])
        self.assertTrue(created.user.check_password(response.data["temporary_password"]))
        self.assertEqual(created.full_name, "Zawadi Juma")
        self.assertEqual(created.father_name, "Juma Musa")
        self.assertEqual(created.region, "Mbeya")
        self.assertEqual(created.kin1_relationship, "Brother")
        self.assertEqual(created.kin2_phone, "+255700000004")

    def test_student_registration_errors_identify_the_invalid_field(self):
        self.client.force_authenticate(user=self.admin)
        invalid_name = self.client.post(
            "/api/portal/students/",
            {"full_name": ["Not", "a", "string"]},
            format="json",
        )
        self.assertEqual(invalid_name.status_code, 400)
        self.assertEqual(invalid_name.data["field"], "full_name")

        invalid_email = self.client.post(
            "/api/portal/students/",
            {"full_name": "Student Name", "email": "not-an-email"},
            format="json",
        )
        self.assertEqual(invalid_email.status_code, 400)
        self.assertEqual(invalid_email.data["field"], "email")

    def test_profile_photos_are_uploaded_shown_in_accounts_and_access_controlled(self):
        self.client.force_authenticate(user=self.admin)
        created_response = self.client.post(
            "/api/portal/students/",
            {
                "full_name": "Photo Student",
                "class": "Form 2",
                "profile_photo": portrait_upload(),
            },
            format="multipart",
        )
        self.assertEqual(created_response.status_code, 201)
        self.assertTrue(created_response.data["profile_photo_url"])
        created_student = Student.objects.get(pk=created_response.data["id"])
        student_profile = UserProfile.objects.get(user=created_student.user)
        self.addCleanup(student_profile.photo.delete, save=False)

        admin_photo = self.client.get(created_response.data["profile_photo_url"])
        self.assertEqual(admin_photo.status_code, 200)
        self.assertEqual(admin_photo["Content-Type"], "image/png")
        self.assertTrue(b"".join(admin_photo.streaming_content).startswith(b"\x89PNG"))

        student_client = APIClient()
        student_client.force_authenticate(user=created_student.user)
        own_photo = student_client.get(created_response.data["profile_photo_url"])
        other_photo = student_client.get(
            f"/api/portal/profile-photos/{self.other_user.pk}/"
        )
        self.assertEqual(own_photo.status_code, 200)
        self.assertEqual(other_photo.status_code, 403)
        self.assertEqual(
            student_client.get("/api/portal/session/").data["profile_photo_url"],
            created_response.data["profile_photo_url"],
        )

        updated_photo = self.client.patch(
            "/api/portal/profile/",
            {"profile_photo": portrait_upload("admin.png")},
            format="multipart",
        )
        self.assertEqual(updated_photo.status_code, 200)
        self.assertEqual(
            updated_photo.data["profile_photo_url"],
            f"/api/portal/profile-photos/{self.admin.pk}/",
        )
        admin_profile = UserProfile.objects.get(user=self.admin)
        self.addCleanup(admin_profile.photo.delete, save=False)

    def test_invalid_profile_photo_is_rejected(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.post(
            "/api/portal/students/",
            {
                "full_name": "Invalid Photo Student",
                "profile_photo": SimpleUploadedFile(
                    "not-an-image.png",
                    b"not a real png",
                    content_type="image/png",
                ),
            },
            format="multipart",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("valid image", response.data["detail"])

    def test_temporary_password_blocks_results_until_changed(self):
        self.student.must_change_password = True
        self.student.save(update_fields=["must_change_password"])
        self.client.force_authenticate(user=self.student_user)
        response = self.client.get("/api/portal/student/results/")
        self.assertEqual(response.status_code, 403)
        self.assertIn("temporary password", response.data["detail"])

    def test_result_slip_is_a_pdf_for_the_signed_in_student(self):
        self.client.force_authenticate(user=self.student_user)
        response = self.client.get("/api/portal/student/results/slip.pdf")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertTrue(response.content.startswith(b"%PDF-"))

    def test_import_preview_marks_unknown_and_duplicate_rows_invalid(self):
        self.client.force_authenticate(user=self.admin)
        upload = SimpleUploadedFile(
            "results.csv",
            (
                "RegNo,Subject,Marks,Term\n"
                "MB001,Physics,78,Term 2\n"
                "MB001,Physics,79,Term 2\n"
                "MB999,Chemistry,101,Term 2\n"
            ).encode(),
            content_type="text/csv",
        )
        response = self.client.post(
            "/api/portal/import/preview/", {"file": upload}, format="multipart"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["valid_count"], 1)
        self.assertEqual(response.data["invalid_count"], 2)
        self.assertIn("Duplicate", " ".join(response.data["rows"][1]["errors"]))

    def test_import_confirmation_saves_only_valid_selected_rows(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.post(
            "/api/portal/import/confirm/",
            {
                "rows": [
                    {
                        "row_number": 2,
                        "regno": "mb001",
                        "student_name": "Amina Mushi",
                        "subject": "Physics",
                        "marks": "78",
                        "term": "Term 2",
                        "selected": True,
                    },
                    {
                        "row_number": 3,
                        "regno": "MB999",
                        "subject": "Chemistry",
                        "marks": "101",
                        "term": "Term 2",
                        "selected": True,
                    },
                ]
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"imported": 1, "skipped": 1})
        self.assertTrue(
            StudentResult.objects.filter(student=self.student, subject="Physics").exists()
        )

    def test_teacher_csv_import_is_limited_to_assigned_classes(self):
        teacher_group, _ = Group.objects.get_or_create(name="Teacher")
        teacher = User.objects.create_user(username="csvteacher")
        teacher.groups.add(teacher_group)
        TeacherClassAssignment.objects.create(
            teacher=teacher,
            student_class="Form 2",
        )
        self.other_student.student_class = "Form 3"
        self.other_student.save(update_fields=["student_class"])
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=teacher)
        upload = SimpleUploadedFile(
            "teacher-results.csv",
            (
                "RegNo,Subject,Marks,Term,Class\n"
                "MB001,Physics,78,Term 2,Form 2\n"
                "MB002,Chemistry,82,Term 2,Form 3\n"
            ).encode(),
            content_type="text/csv",
        )

        preview = teacher_client.post(
            "/api/portal/teacher/import/preview/",
            {"file": upload},
            format="multipart",
        )
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.data["valid_count"], 1)
        self.assertEqual(preview.data["invalid_count"], 1)
        self.assertIn(
            "assigned classes",
            " ".join(preview.data["rows"][1]["errors"]),
        )

        confirmed = teacher_client.post(
            "/api/portal/teacher/import/confirm/",
            {"rows": preview.data["rows"]},
            format="json",
        )
        self.assertEqual(confirmed.status_code, 200)
        self.assertEqual(confirmed.data, {"imported": 1, "skipped": 1})
        self.assertTrue(
            StudentResult.objects.filter(student=self.student, subject="Physics").exists()
        )
        self.assertFalse(
            StudentResult.objects.filter(student=self.other_student, subject="Chemistry").exists()
        )

    def test_import_year_and_year_of_study_are_saved_from_csv(self):
        self.client.force_authenticate(user=self.admin)
        upload = SimpleUploadedFile(
            "results.csv",
            b"RegNo,Subject,Marks,Term,Year,Class\n"
            b"MB001,History,88,Term 1,2024,Form 1\n",
            content_type="text/csv",
        )
        preview = self.client.post(
            "/api/portal/import/preview/", {"file": upload}, format="multipart"
        )
        self.assertEqual(preview.status_code, 200)
        self.assertTrue(preview.data["rows"][0]["valid"])
        self.assertEqual(preview.data["rows"][0]["academic_year"], "2024")
        self.assertEqual(preview.data["rows"][0]["student_class"], "Form 1")

        confirmation = self.client.post(
            "/api/portal/import/confirm/",
            {"rows": preview.data["rows"]},
            format="json",
        )
        self.assertEqual(confirmation.data, {"imported": 1, "skipped": 0})
        result = StudentResult.objects.get(student=self.student, subject="History")
        self.assertEqual(result.academic_year, 2024)
        self.assertEqual(result.student_class, "Form 1")

    def test_login_requires_a_csrf_token(self):
        client = APIClient(enforce_csrf_checks=True)
        csrf = client.get("/api/portal/csrf/")
        self.assertEqual(csrf.status_code, 200)
        response = client.post(
            "/api/portal/login/",
            {"identifier": "MB001", "password": "Student-password-8"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        response = client.post(
            "/api/portal/login/",
            {"identifier": "MB001", "password": "Student-password-8"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf.data["csrfToken"],
        )
        self.assertEqual(response.status_code, 200)

# Create your tests here.
