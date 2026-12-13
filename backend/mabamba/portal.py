import csv
import io
import json
import mimetypes
import re
import secrets
import uuid
from datetime import timedelta
from decimal import Decimal, InvalidOperation
from xml.sax.saxutils import escape

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Q
from django.db.models.functions import Lower
from django.http import FileResponse, HttpResponse
from django.middleware.csrf import get_token
from django.utils import timezone
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from openpyxl import load_workbook
from rest_framework import status
from rest_framework import generics
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .models import (
    Event,
    ExamResult,
    HeroSlide,
    ParentFeedback,
    ResultImport,
    SchoolLeader,
    SchoolInfo,
    Student,
    StudentResult,
    TeacherClassAccessRequest,
    TeacherClassAssignment,
    TeacherClassSubjectAssignment,
    UserProfile,
    validate_profile_image,
)
from .serializers import (
    EventSerializer,
    ExamResultSerializer,
    HeroSlideSerializer,
    ParentFeedbackSerializer,
    SchoolInfoSerializer,
    SchoolLeaderSerializer,
    StudentResultSerializer,
    StudentSerializer,
    account_photo_url,
)


User = get_user_model()
MAX_IMPORT_SIZE = 5 * 1024 * 1024
MAX_IMPORT_ROWS = 5000
HEADMASTER_GROUP = "Headmaster"
TEACHER_GROUP = "Teacher"


def _portal_role(user):
    if user.groups.filter(name=HEADMASTER_GROUP).exists():
        return "headmaster"
    if user.groups.filter(name=TEACHER_GROUP).exists():
        return "teacher"
    if user.is_staff:
        return "admin"
    return "student"


class IsSchoolAdmin(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and _portal_role(request.user) in ("admin", "headmaster")
        )


class IsTeacher(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and _portal_role(request.user) == "teacher"
        )


class IsResultEntryUser(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and _portal_role(request.user) in ("admin", "headmaster", "teacher")
        )


def _class_names_for_teacher(user):
    return list(
        TeacherClassAssignment.objects.filter(teacher=user)
        .order_by("student_class")
        .values_list("student_class", flat=True)
    )


def _teacher_has_class(user, student_class):
    return TeacherClassAssignment.objects.filter(
        teacher=user, student_class__iexact=student_class
    ).exists()


def _student_for_user(user):
    try:
        return user.student_profile
    except Student.DoesNotExist:
        return None


def _student_payload(student):
    return {
        "id": student.pk,
        "registration_number": student.registration_number,
        "full_name": student.full_name,
        "student_class": student.student_class,
        "must_change_password": student.must_change_password,
        "profile_photo_url": account_photo_url(student.user),
    }


def _student_profile_payload(student):
    return {
        "profile_photo_url": account_photo_url(student.user),
        "email": student.email,
        "phone": student.phone,
        "father_name": student.father_name,
        "father_phone": student.father_phone,
        "mother_name": student.mother_name,
        "mother_phone": student.mother_phone,
        "guardian_name": student.guardian_name,
        "guardian_relationship": student.guardian_relationship,
        "guardian_phone": student.guardian_phone,
        "home_address": student.home_address,
        "region": student.region,
        "district": student.district,
        "ward_or_village": student.ward_or_village,
    }


def _save_profile_photo(user, uploaded_photo):
    profile, _ = UserProfile.objects.get_or_create(user=user)
    previous_photo_name = profile.photo.name if profile.photo else None
    profile.photo = uploaded_photo
    profile.save(update_fields=["photo"])
    if previous_photo_name and previous_photo_name != profile.photo.name:
        profile.photo.storage.delete(previous_photo_name)
    return profile


def _class_ranking(student, term=None, academic_year=None, student_class=None):
    class_level = student_class if student_class is not None else student.student_class
    if not class_level:
        return None

    results = StudentResult.objects.filter(
        student__is_active=True,
        student__user__is_active=True,
        student_class__iexact=class_level,
    )
    if academic_year is not None:
        results = results.filter(academic_year=academic_year)
    if term is not None:
        results = results.filter(term__iexact=term)
    averages = [
        (item["student_id"], round(float(item["average"]), 2))
        for item in results.values("student_id").annotate(average=Avg("marks")).order_by()
    ]
    averages.sort(key=lambda item: item[1], reverse=True)
    position = None
    previous_average = None
    current_rank = 0
    for index, (student_id, average) in enumerate(averages, start=1):
        if previous_average is None or average != previous_average:
            current_rank = index
        if student_id == student.pk:
            position = current_rank
            break
        previous_average = average
    if position is None:
        return None

    return {
        "position": position,
        "class_size": len(averages),
        "average": dict(averages).get(student.pk),
    }


@ensure_csrf_cookie
@api_view(["GET"])
@permission_classes([AllowAny])
def csrf_cookie(request):
    return Response({"csrfToken": get_token(request)})


@csrf_protect
@api_view(["POST"])
@permission_classes([AllowAny])
def portal_login(request):
    identifier = " ".join(str(request.data.get("identifier", "")).split())
    password = request.data.get("password", "")
    if not identifier or not isinstance(password, str) or not password:
        return Response(
            {"detail": "Enter your registration number or full name and password."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    student = None
    if re.fullmatch(r"MB\d+", identifier, flags=re.IGNORECASE):
        student = Student.objects.select_related("user").filter(
            registration_number__iexact=identifier,
            is_active=True,
            user__is_active=True,
        ).first()
    else:
        matches = list(
            Student.objects.select_related("user").filter(full_name__iexact=identifier)
        )
        if len(matches) > 1:
            return Response(
                {
                    "detail": (
                        "More than one student has that name. "
                        "Please sign in with your registration number."
                    ),
                    "code": "ambiguous_name",
                },
                status=status.HTTP_409_CONFLICT,
            )
        if matches:
            student = matches[0]

    if student:
        user = student.user if student.user.check_password(password) else None
    else:
        user = authenticate(request, username=identifier, password=password)

    if not user or not user.is_active:
        return Response(
            {"detail": "Invalid credentials or inactive account."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    role = _portal_role(user)
    if role == "student":
        student = _student_for_user(user)
        if not student or not student.is_active:
            return Response(
                {"detail": "Invalid credentials or inactive account."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

    login(
        request,
        user,
        backend="django.contrib.auth.backends.ModelBackend",
    )
    if role != "student":
        return Response(
            {
                "role": role,
                "name": user.get_full_name() or user.get_username(),
            }
        )
    return Response({"role": "student", **_student_payload(student)})


# DRF marks function-based API views exempt; opt this credential endpoint back
# into Django's CSRF middleware as well as the explicit csrf_protect wrapper.
portal_login.csrf_exempt = False


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def portal_logout(request):
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def portal_session(request):
    role = _portal_role(request.user)
    if role != "student":
        payload = {
            "role": role,
            "name": request.user.get_full_name() or request.user.username,
            "profile_photo_url": account_photo_url(request.user),
        }
        if role == "teacher":
            payload["assigned_classes"] = _class_names_for_teacher(request.user)
        return Response(payload)
    student = _student_for_user(request.user)
    if not student or not student.is_active:
        logout(request)
        return Response(
            {"detail": "This account is not an active student account."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return Response({"role": "student", **_student_payload(student)})


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def account_profile(request):
    if request.method == "GET":
        return Response({
            "name": request.user.get_full_name() or request.user.username,
            "profile_photo_url": account_photo_url(request.user),
        })

    uploaded_photo = request.FILES.get("profile_photo")
    if not uploaded_photo:
        return _admin_error("Choose a profile photo to upload.")
    try:
        validate_profile_image(uploaded_photo)
    except ValidationError as error:
        return _admin_error(error.messages[0])
    profile = _save_profile_photo(request.user, uploaded_photo)
    return Response({
        "profile_photo_url": f"/api/portal/profile-photos/{request.user.pk}/"
        if profile.photo else None,
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def account_profile_photo(request, user_id):
    if user_id != request.user.pk and _portal_role(request.user) not in (
        "admin",
        "headmaster",
    ):
        return _admin_error(
            "You cannot view this profile photo.",
            status.HTTP_403_FORBIDDEN,
        )
    try:
        profile = UserProfile.objects.get(user_id=user_id)
    except UserProfile.DoesNotExist:
        return _admin_error("Profile photo not found.", status.HTTP_404_NOT_FOUND)
    if not profile.photo:
        return _admin_error("Profile photo not found.", status.HTTP_404_NOT_FOUND)
    content_type = mimetypes.guess_type(profile.photo.name)[0] or "application/octet-stream"
    response = FileResponse(profile.photo.open("rb"), content_type=content_type)
    response["Cache-Control"] = "private, max-age=300"
    response["X-Content-Type-Options"] = "nosniff"
    return response


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def change_student_password(request):
    student = _student_for_user(request.user)
    if not student or not student.is_active:
        return Response(
            {"detail": "Only active student accounts can change a student password."},
            status=status.HTTP_403_FORBIDDEN,
        )

    current_password = request.data.get("current_password", "")
    new_password = request.data.get("new_password", "")
    if not request.user.check_password(current_password):
        return Response(
            {"current_password": ["Current password is incorrect."]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if not isinstance(new_password, str):
        return Response(
            {"new_password": ["Enter a valid password."]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        validate_password(new_password, request.user)
    except ValidationError as error:
        return Response(
            {"new_password": list(error.messages)},
            status=status.HTTP_400_BAD_REQUEST,
        )

    request.user.set_password(new_password)
    request.user.save(update_fields=["password"])
    student.must_change_password = False
    student.save(update_fields=["must_change_password"])
    from django.contrib.auth import update_session_auth_hash

    update_session_auth_hash(request, request.user)
    return Response({"detail": "Password changed successfully."})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def student_results(request):
    student = _student_for_user(request.user)
    if not student or not student.is_active:
        return Response(
            {"detail": "Only active student accounts can view student results."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if student.must_change_password:
        return Response(
            {"detail": "Change your temporary password to view your results."},
            status=status.HTTP_403_FORBIDDEN,
        )
    results = StudentResult.objects.filter(student=student)
    data = StudentResultSerializer(results, many=True).data
    average = results.aggregate(value=Avg("marks"))["value"]
    overall_ranking = _class_ranking(student)
    result_groups = list(
        results.order_by()
        .values("academic_year", "student_class", "term")
        .distinct()
    )
    class_positions = []
    year_classes = {
        (item["academic_year"], item["student_class"])
        for item in result_groups
        if item["student_class"]
    }
    for academic_year, student_class in sorted(year_classes):
        ranking = _class_ranking(
            student,
            academic_year=academic_year,
            student_class=student_class,
        )
        if ranking:
            class_positions.append(
                {
                    "academic_year": academic_year,
                    "student_class": student_class,
                    "term": "",
                    **ranking,
                }
            )
        terms = sorted(
            {
                item["term"]
                for item in result_groups
                if item["academic_year"] == academic_year
                and item["student_class"] == student_class
            }
        )
        for term in terms:
            ranking = _class_ranking(
                student,
                term=term,
                academic_year=academic_year,
                student_class=student_class,
            )
            if ranking:
                class_positions.append(
                    {
                        "academic_year": academic_year,
                        "student_class": student_class,
                        "term": term,
                        **ranking,
                    }
                )
    term_positions = [
        position for position in class_positions if position["term"]
    ]
    return Response(
        {
            "student": _student_payload(student),
            "profile": _student_profile_payload(student),
            "results": data,
            "overall_average": round(float(average), 2) if average is not None else None,
            "overall_position": overall_ranking["position"] if overall_ranking else None,
            "class_size": overall_ranking["class_size"] if overall_ranking else None,
            "term_positions": term_positions,
            "class_positions": class_positions,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def student_result_slip(request):
    student = _student_for_user(request.user)
    if not student or not student.is_active:
        return Response(
            {"detail": "Only active student accounts can download a result slip."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if student.must_change_password:
        return Response(
            {"detail": "Change your temporary password to download your results."},
            status=status.HTTP_403_FORBIDDEN,
        )

    result_queryset = StudentResult.objects.filter(student=student)
    year = request.query_params.get("academic_year", "").strip()
    student_class = request.query_params.get("student_class", "").strip()
    term = request.query_params.get("term", "").strip()
    if year.isdigit():
        result_queryset = result_queryset.filter(academic_year=int(year))
    if student_class:
        result_queryset = result_queryset.filter(student_class__iexact=student_class)
    if term:
        result_queryset = result_queryset.filter(term__iexact=term)
    results = list(result_queryset)
    average = result_queryset.aggregate(value=Avg("marks"))["value"]
    overall_ranking = None
    if year.isdigit() and student_class:
        overall_ranking = _class_ranking(
            student, academic_year=int(year), student_class=student_class
        )
        if term:
            overall_ranking = _class_ranking(
                student,
                term=term,
                academic_year=int(year),
                student_class=student_class,
            )
    term_ranking_lines = []
    if overall_ranking:
        label = f"{student_class} · {year}"
        if term:
            label = f"{label} · {term}"
        term_ranking_lines.append(
            f"{label}: {overall_ranking['average']:.2f}% average, "
            f"position {overall_ranking['position']} of {overall_ranking['class_size']}"
        )
    output = io.BytesIO()
    document = SimpleDocTemplate(output, pagesize=letter)
    styles = getSampleStyleSheet()
    content = [
        Paragraph("Bonconscili Mabamba Girls Secondary School", styles["Title"]),
        Paragraph("Student Result Slip", styles["Heading2"]),
        Spacer(1, 10),
        Paragraph(
            f"Student: {escape(student.full_name)} &nbsp;&nbsp; "
            f"Registration: {student.registration_number}",
            styles["BodyText"],
        ),
        Paragraph(f"Class: {escape(student.student_class or '-')}", styles["BodyText"]),
        Spacer(1, 12),
    ]
    rows = [["Year", "Class", "Term", "Subject", "Marks", "Grade"]]
    rows.extend(
        [
            [
                item.academic_year,
                item.student_class or "-",
                item.term,
                item.subject,
                f"{item.marks:.2f}",
                item.grade,
            ]
            for item in results
        ]
    )
    if not results:
        rows.append(["No results available", "", "", "", "", ""])
    table = Table(rows, repeatRows=1, colWidths=[48, 62, 70, 132, 62, 45])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#641c32")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#dce3ed")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f4f7fb")]),
                ("PADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    content.extend(
        [
            table,
            Spacer(1, 12),
            Paragraph(
                f"Overall average: {float(average):.2f}" if average is not None else "Overall average: -",
                styles["Heading3"],
            ),
        ]
    )
    if overall_ranking:
        content.append(
            Paragraph(
                f"Overall class position: {overall_ranking['position']} "
                f"of {overall_ranking['class_size']}",
                styles["Heading3"],
            )
        )
    for line in term_ranking_lines:
        content.append(Paragraph(f"Term position — {line}", styles["BodyText"]))
    document.build(content)
    response = HttpResponse(output.getvalue(), content_type="application/pdf")
    response["Content-Disposition"] = (
        f'attachment; filename="result-slip-{student.registration_number}.pdf"'
    )
    return response


def _admin_error(detail, code=status.HTTP_400_BAD_REQUEST):
    return Response({"detail": detail}, status=code)


def _admin_field_error(field, detail, code=status.HTTP_400_BAD_REQUEST):
    return Response(
        {"detail": detail, "field": field},
        status=code,
    )


@api_view(["GET", "POST"])
@permission_classes([IsSchoolAdmin])
def admin_students(request):
    if request.method == "GET":
        queryset = Student.objects.select_related("user")
        query = request.query_params.get("search", "").strip()
        if query:
            queryset = queryset.filter(
                Q(full_name__icontains=query)
                | Q(registration_number__icontains=query)
                | Q(student_class__icontains=query)
            )
        if request.query_params.get("active") in ("true", "false"):
            queryset = queryset.filter(
                is_active=request.query_params["active"] == "true"
            )
        return Response(StudentSerializer(queryset, many=True).data)

    data = request.data
    profile_photo = request.FILES.get("profile_photo")
    if profile_photo:
        try:
            validate_profile_image(profile_photo)
        except ValidationError as error:
            return _admin_field_error("profile_photo", error.messages[0])
    text_fields = (
        "full_name", "class", "student_class", "email", "phone", "password",
        "father_name", "father_phone", "mother_name", "mother_phone",
        "guardian_name", "guardian_relationship", "guardian_phone",
        "home_address", "region", "district", "ward_or_village",
        "kin1_name", "kin1_relationship", "kin1_phone", "kin1_email",
        "kin1_address", "kin2_name", "kin2_relationship", "kin2_phone",
        "kin2_email", "kin2_address",
    )
    for field in text_fields:
        value = data.get(field)
        if value is not None and not isinstance(value, str):
            return _admin_field_error(field, "Enter text for this field.")
    full_name = " ".join((data.get("full_name") or "").split())
    student_class = (data.get("class", data.get("student_class")) or "").strip()
    email = (data.get("email") or "").strip()
    phone = (data.get("phone") or "").strip()
    password = data.get("password") or ""
    family_fields = (
        "father_name", "father_phone", "mother_name", "mother_phone",
        "guardian_name", "guardian_relationship", "guardian_phone",
        "home_address", "region", "district", "ward_or_village",
        "kin1_name", "kin1_relationship", "kin1_phone", "kin1_email",
        "kin1_address", "kin2_name", "kin2_relationship", "kin2_phone",
        "kin2_email", "kin2_address",
    )
    family_data = {
        field: " ".join((data.get(field) or "").split()) if field not in {
            "father_phone", "mother_phone", "guardian_phone",
            "kin1_phone", "kin2_phone", "kin1_email", "kin2_email",
        } else (data.get(field) or "").strip()
        for field in family_fields
    }
    if not full_name or len(full_name) > 150:
        return _admin_field_error("full_name", "Enter a full name of 1–150 characters.")
    if len(student_class) > 50:
        return _admin_field_error("class", "Class must not exceed 50 characters.")
    if len(phone) > 30:
        return _admin_field_error("phone", "Phone must not exceed 30 characters.")
    if len(email) > 254:
        return _admin_field_error("email", "Email must not exceed 254 characters.")
    if email:
        try:
            validate_email(email)
        except ValidationError:
            return _admin_field_error("email", "Enter a valid email address.")
    if password and not isinstance(password, str):
        return _admin_field_error("password", "Enter a valid password.")
    for field in (
        "father_name", "mother_name", "guardian_name",
        "kin1_name", "kin2_name",
    ):
        if len(family_data[field]) > 150:
            return _admin_field_error(
                field,
                f"{field.replace('_', ' ').title()} must not exceed 150 characters.",
            )
    for field in ("home_address", "kin1_address", "kin2_address"):
        if len(family_data[field]) > 255:
            return _admin_field_error(
                field,
                f"{field.replace('_', ' ').title()} must not exceed 255 characters.",
            )
    for field in ("region", "district", "ward_or_village"):
        if len(family_data[field]) > 100:
            return _admin_field_error(
                field,
                f"{field.replace('_', ' ').title()} must not exceed 100 characters.",
            )
    if len(family_data["guardian_relationship"]) > 50:
        return _admin_field_error(
            "guardian_relationship",
            "Guardian relationship must not exceed 50 characters.",
        )
    for field in ("kin1_relationship", "kin2_relationship"):
        if len(family_data[field]) > 50:
            return _admin_field_error(
                field,
                "Next of kin relationship must not exceed 50 characters.",
            )
    for field in (
        "father_phone", "mother_phone", "guardian_phone",
        "kin1_phone", "kin2_phone",
    ):
        if len(family_data[field]) > 30:
            return _admin_field_error(
                field,
                "Contact phone numbers must not exceed 30 characters.",
            )
    for field in ("kin1_email", "kin2_email"):
        if family_data[field]:
            try:
                validate_email(family_data[field])
            except ValidationError:
                return _admin_field_error(field, "Enter a valid email address.")

    username = f"pending-{uuid.uuid4().hex}"
    temporary_password = password or secrets.token_urlsafe(12)
    user = User(username=username, first_name=full_name)
    try:
        validate_password(temporary_password, user)
    except ValidationError as error:
        return Response(
            {
                "detail": " ".join(error.messages),
                "field": "password",
                "password": list(error.messages),
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    with transaction.atomic():
        user.set_password(temporary_password)
        user.save()
        student = Student.objects.create(
            user=user,
            full_name=full_name,
            student_class=student_class,
            email=email,
            phone=phone,
            **family_data,
        )
        if profile_photo:
            _save_profile_photo(user, profile_photo)
        student.registration_number = f"MB{student.pk:03d}"
        student.save(update_fields=["registration_number"])
        user.username = student.registration_number
        user.save(update_fields=["username"])

    return Response(
        {
            **StudentSerializer(student).data,
            "temporary_password": temporary_password,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET"])
@permission_classes([IsSchoolAdmin])
def admin_student_lookup(request):
    query = " ".join(request.query_params.get("q", "").split())
    if len(query) < 2:
        return Response([])
    queryset = Student.objects.filter(is_active=True)
    if re.fullmatch(r"MB\d+", query, flags=re.IGNORECASE):
        queryset = queryset.filter(registration_number__iexact=query)
    else:
        queryset = queryset.filter(
            Q(full_name__icontains=query)
            | Q(registration_number__icontains=query)
        )
    return Response(StudentSerializer(queryset[:20], many=True).data)


@api_view(["PATCH"])
@permission_classes([IsSchoolAdmin])
def admin_student_detail(request, student_id):
    try:
        student = Student.objects.get(pk=student_id)
    except Student.DoesNotExist:
        return _admin_error("Student not found.", status.HTTP_404_NOT_FOUND)

    data = request.data.copy()
    profile_photo = request.FILES.get("profile_photo")
    if profile_photo:
        try:
            validate_profile_image(profile_photo)
        except ValidationError as error:
            return _admin_field_error("profile_photo", error.messages[0])
        data.pop("profile_photo", None)
    if "full_name" in data:
        data["full_name"] = " ".join(str(data["full_name"]).split())
    if "class" in data:
        data["student_class"] = data.pop("class")
    serializer = StudentSerializer(student, data=data, partial=True)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    serializer.save()
    if profile_photo:
        _save_profile_photo(student.user, profile_photo)
    if "is_active" in data:
        student.user.is_active = student.is_active
        student.user.save(update_fields=["is_active"])
    return Response(serializer.data)


def _parse_academic_year(value):
    try:
        year_value = Decimal(str(value).strip())
    except (InvalidOperation, TypeError, ValueError):
        return None
    if not year_value.is_finite() or year_value != year_value.to_integral_value():
        return None
    return int(year_value)


def _validated_result(student, data, existing=None):
    subject = " ".join(str(data.get("subject", "")).split())
    term = " ".join(str(data.get("term", "")).split())
    if not subject or not term:
        return None, {"detail": "Subject and term are required."}
    if len(subject) > 100 or len(term) > 60:
        return None, {"detail": "Subject or term exceeds the allowed length."}
    raw_year = data.get("academic_year", data.get("year"))
    if raw_year in (None, ""):
        year_in_term = re.search(r"\b(20\d{2})\b", term)
        raw_year = (
            existing.academic_year if existing else
            year_in_term.group(1) if year_in_term else timezone.localdate().year
        )
    academic_year = _parse_academic_year(raw_year)
    if academic_year is None:
        return None, {"academic_year": ["Enter a valid academic year."]}
    if academic_year < 2000 or academic_year > timezone.localdate().year + 1:
        return None, {
            "academic_year": [
                f"Academic year must be between 2000 and {timezone.localdate().year + 1}."
            ]
        }
    try:
        marks = Decimal(str(data.get("marks", "")))
    except (InvalidOperation, ValueError):
        return None, {"marks": ["Enter a number from 0 to 100."]}
    if not marks.is_finite() or marks < 0 or marks > 100:
        return None, {"marks": ["Marks must be between 0 and 100."]}
    if marks.as_tuple().exponent < -2:
        return None, {"marks": ["Marks may have no more than two decimal places."]}
    duplicate = StudentResult.objects.filter(
        student=student,
        subject__iexact=subject,
        term__iexact=term,
        academic_year=academic_year,
    )
    if existing is not None:
        duplicate = duplicate.exclude(pk=existing.pk)
    if duplicate.exists():
        return None, {
            "detail": "A result for this subject, term and academic year already exists."
        }
    raw_student_class = data.get("student_class")
    if raw_student_class is None or not str(raw_student_class).strip():
        raw_student_class = existing.student_class if existing else student.student_class
    student_class = " ".join(str(raw_student_class).split())
    if len(student_class) > 50:
        return None, {"student_class": ["Year of study must not exceed 50 characters."]}
    return {
        "student": student,
        "subject": subject,
        "term": term,
        "marks": marks,
        "academic_year": academic_year,
        "student_class": student_class,
    }, None


@api_view(["GET", "POST"])
@permission_classes([IsSchoolAdmin])
def admin_results(request):
    if request.method == "GET":
        queryset = StudentResult.objects.select_related("student")
        query = request.query_params.get("search", "").strip()
        term = request.query_params.get("term", "").strip()
        if query:
            queryset = queryset.filter(
                Q(student__full_name__icontains=query)
                | Q(student__registration_number__icontains=query)
                | Q(subject__icontains=query)
            )
        if term:
            queryset = queryset.filter(term__iexact=term)
        return Response(StudentResultSerializer(queryset, many=True).data)

    registration_number = str(
        request.data.get("registration_number", request.data.get("regno", ""))
    ).strip()
    try:
        student = Student.objects.get(
            registration_number__iexact=registration_number, is_active=True
        )
    except Student.DoesNotExist:
        return _admin_error("Select an active student using a valid registration number.")
    values, error = _validated_result(student, request.data)
    if error:
        return Response(error, status=status.HTTP_400_BAD_REQUEST)
    try:
        result = StudentResult.objects.create(**values)
    except IntegrityError:
        return _admin_error(
            "A result for this subject, term and academic year already exists."
        )
    return Response(
        StudentResultSerializer(result).data, status=status.HTTP_201_CREATED
    )


@api_view(["GET", "POST"])
@permission_classes([IsResultEntryUser])
def bulk_results(request):
    role = _portal_role(request.user)
    if request.method == "GET":
        if role == "teacher":
            class_names = _class_names_for_teacher(request.user)
        else:
            class_names = list(
                Student.objects.filter(
                    is_active=True,
                    user__is_active=True,
                    student_class__gt="",
                )
                .order_by("student_class")
                .values_list("student_class", flat=True)
                .distinct()
            )
        subject_names = set(
            StudentResult.objects.order_by()
            .values_list("subject", flat=True)
            .distinct()
        )
        subject_names.update(
            TeacherClassSubjectAssignment.objects.order_by()
            .values_list("subject", flat=True)
            .distinct()
        )
        subject_options = sorted(subject_names, key=str.casefold)

        class_name = " ".join(str(request.query_params.get("class", "")).split())
        if not class_name:
            return Response({"classes": class_names, "subjects": subject_options})
        if role == "teacher" and not _teacher_has_class(request.user, class_name):
            return _admin_error(
                "You can only enter results for your assigned classes.",
                status.HTTP_403_FORBIDDEN,
            )
        students = Student.objects.filter(
            is_active=True,
            user__is_active=True,
            student_class__iexact=class_name,
        ).order_by("full_name", "registration_number")
        if not students.exists():
            return _admin_error(
                "No active students were found in that class.",
                status.HTTP_404_NOT_FOUND,
            )
        return Response({
            "classes": class_names,
            "subjects": subject_options,
            "student_class": students.first().student_class,
            "students": list(students.values(
                "id", "registration_number", "full_name", "student_class"
            )),
        })

    class_name = " ".join(str(request.data.get("student_class", "")).split())
    term = " ".join(str(request.data.get("term", "")).split())
    subjects = request.data.get("subjects")
    student_rows = request.data.get("students")
    if not class_name or len(class_name) > 50:
        return _admin_error("Enter a valid class name.")
    if role == "teacher" and not _teacher_has_class(request.user, class_name):
        return _admin_error(
            "You can only enter results for your assigned classes.",
            status.HTTP_403_FORBIDDEN,
        )
    if not term or len(term) > 60:
        return _admin_error("Enter a valid term of up to 60 characters.")
    if not isinstance(subjects, list) or len(subjects) != 6:
        return _admin_error("Enter exactly six subjects.")
    normalized_subjects = []
    seen_subjects = set()
    for raw_subject in subjects:
        if not isinstance(raw_subject, str):
            return _admin_error("Subject names must be text.")
        subject = " ".join(raw_subject.split())
        normalized_subject = subject.casefold()
        if not subject or len(subject) > 100:
            return _admin_error("Each subject must contain 1–100 characters.")
        if normalized_subject in seen_subjects:
            return _admin_error("Each of the six subject names must be unique.")
        normalized_subjects.append(subject)
        seen_subjects.add(normalized_subject)

    academic_year = _parse_academic_year(
        request.data.get("academic_year", timezone.localdate().year)
    )
    if academic_year is None or not (
        2000 <= academic_year <= timezone.localdate().year + 1
    ):
        return _admin_error("Enter a valid academic year.")
    if not isinstance(student_rows, list):
        return _admin_error("Student marks must be supplied as a list.")

    roster = list(Student.objects.filter(
        is_active=True,
        user__is_active=True,
        student_class__iexact=class_name,
    ))
    if not roster:
        return _admin_error("No active students were found in that class.")

    students_by_registration = {
        student.registration_number.casefold(): student for student in roster
    }
    submitted_students = {}
    for row in student_rows:
        if not isinstance(row, dict):
            return _admin_error("Each student result row must be an object.")
        registration_number = str(row.get("registration_number", "")).strip()
        student = students_by_registration.get(registration_number.casefold())
        if student is None:
            return _admin_error(
                "A submitted student is not active in the selected class."
            )
        registration_key = student.registration_number.casefold()
        if registration_key in submitted_students:
            return _admin_error("A student appears more than once in the submission.")
        marks_values = row.get("marks")
        if not isinstance(marks_values, list) or len(marks_values) != 6:
            return _admin_error(
                f"Enter six marks for {student.full_name}."
            )

        marks = []
        for value in marks_values:
            try:
                mark = Decimal(str(value).strip())
            except (InvalidOperation, TypeError, ValueError):
                return _admin_error(
                    f"Enter a valid mark from 0 to 100 for {student.full_name}."
                )
            if not mark.is_finite() or mark < 0 or mark > 100:
                return _admin_error(
                    f"Marks for {student.full_name} must be between 0 and 100."
                )
            if mark.as_tuple().exponent < -2:
                return _admin_error(
                    f"Marks for {student.full_name} may have at most two decimals."
                )
            marks.append(mark)
        submitted_students[registration_key] = (student, marks)

    if set(submitted_students) != set(students_by_registration):
        return _admin_error(
            "Submit marks for every active student in the selected class."
        )

    duplicate_subjects = Q()
    for subject in normalized_subjects:
        duplicate_subjects |= Q(subject__iexact=subject)
    if StudentResult.objects.filter(
        student__in=roster,
        term__iexact=term,
        academic_year=academic_year,
    ).filter(duplicate_subjects).exists():
        return _admin_error(
            "Some results already exist for this class, term and academic year. "
            "Review or update those results before submitting the bulk entry.",
            status.HTTP_409_CONFLICT,
        )

    records = [
        StudentResult(
            student=student,
            subject=subject,
            marks=marks[index],
            term=term,
            academic_year=academic_year,
            student_class=student.student_class,
        )
        for student, marks in submitted_students.values()
        for index, subject in enumerate(normalized_subjects)
    ]
    try:
        with transaction.atomic():
            StudentResult.objects.bulk_create(records)
    except IntegrityError:
        return _admin_error(
            "A result was added while this form was open. Reload the class results "
            "and check for duplicates before trying again.",
            status.HTTP_409_CONFLICT,
        )

    return Response(
        {
            "created_count": len(records),
            "student_count": len(submitted_students),
            "subjects": normalized_subjects,
            "student_class": class_name,
            "term": term,
            "academic_year": academic_year,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["PATCH", "DELETE"])
@permission_classes([IsSchoolAdmin])
def admin_result_detail(request, result_id):
    try:
        result = StudentResult.objects.select_related("student").get(pk=result_id)
    except StudentResult.DoesNotExist:
        return _admin_error("Result not found.", status.HTTP_404_NOT_FOUND)
    if request.method == "DELETE":
        result.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    values, error = _validated_result(result.student, request.data, existing=result)
    if error:
        return Response(error, status=status.HTTP_400_BAD_REQUEST)
    for field, value in values.items():
        setattr(result, field, value)
    try:
        result.save()
    except IntegrityError:
        return _admin_error(
            "A result for this subject, term and academic year already exists."
        )
    return Response(StudentResultSerializer(result).data)


@api_view(["GET"])
@permission_classes([IsResultEntryUser])
def import_template(request):
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = 'attachment; filename="results-template.csv"'
    writer = csv.writer(response)
    writer.writerow(["RegNo", "Subject", "Marks", "Term", "Year", "Class"])
    writer.writerow(
        ["MB001", "Mathematics", "85", "Term 1", timezone.localdate().year, "Form 2"]
    )
    return response


def _read_import_file(upload):
    if not upload:
        raise ValueError("Choose an .xlsx or .csv file to preview.")
    if upload.size > MAX_IMPORT_SIZE:
        raise ValueError("Import files must not exceed 5 MB.")
    name = upload.name.lower()
    if name.endswith(".csv"):
        try:
            text = upload.read().decode("utf-8-sig")
        except UnicodeDecodeError as error:
            raise ValueError("The CSV file must use UTF-8 encoding.") from error
        rows = list(csv.reader(io.StringIO(text)))
    elif name.endswith(".xlsx"):
        try:
            workbook = load_workbook(upload, read_only=True, data_only=True)
            rows = list(workbook.active.iter_rows(values_only=True))
            workbook.close()
        except Exception as error:
            raise ValueError("The Excel file could not be read.") from error
    else:
        raise ValueError("Only .xlsx and .csv files are supported.")
    if len(rows) > MAX_IMPORT_ROWS + 1:
        raise ValueError(f"Import files may contain at most {MAX_IMPORT_ROWS} data rows.")
    if not rows:
        raise ValueError("The import file is empty.")
    headers = [str(value or "").strip().casefold() for value in rows[0]]
    required = ["regno", "subject", "marks", "term"]
    if any(field not in headers for field in required):
        raise ValueError("The file must include RegNo, Subject, Marks, and Term columns.")
    indexes = {field: headers.index(field) for field in required}
    if "year" in headers:
        indexes["academic_year"] = headers.index("year")
    class_header = next(
        (header for header in ("class", "year of study") if header in headers),
        None,
    )
    if class_header:
        indexes["student_class"] = headers.index(class_header)
    return [
        {
            "row_number": row_number,
            **{
                field: (
                    row[indexes[field]]
                    if indexes[field] < len(row) and row[indexes[field]] is not None
                    else ""
                )
                for field in required
            },
            "academic_year": (
                row[indexes["academic_year"]]
                if "academic_year" in indexes
                and indexes["academic_year"] < len(row)
                and row[indexes["academic_year"]] is not None
                else ""
            ),
            "student_class": (
                row[indexes["student_class"]]
                if "student_class" in indexes
                and indexes["student_class"] < len(row)
                and row[indexes["student_class"]] is not None
                else ""
            ),
        }
        for row_number, row in enumerate(rows[1:], start=2)
    ]


def _request_import_rows(request):
    raw_rows = (
        _read_import_file(request.FILES.get("file"))
        if request.FILES.get("file")
        else request.data.get("rows")
    )
    if not isinstance(raw_rows, list):
        raise ValueError("Choose an import file or provide preview rows.")
    if len(raw_rows) > MAX_IMPORT_ROWS:
        raise ValueError(f"Import files may contain at most {MAX_IMPORT_ROWS} data rows.")
    return raw_rows


def _check_import_rows(input_rows):
    prepared = []
    seen = set()
    for item in input_rows:
        if not isinstance(item, dict):
            item = {}
        raw_registration = str(item.get("regno", "")).strip()
        subject = " ".join(str(item.get("subject", "")).split())
        term = " ".join(str(item.get("term", "")).split())
        raw_year = str(item.get("academic_year", item.get("year", ""))).strip()
        student_class = " ".join(
            str(item.get("student_class", "") or "").split()
        )
        if not raw_year:
            year_in_term = re.search(r"\b(20\d{2})\b", term)
            raw_year = (
                year_in_term.group(1) if year_in_term else str(timezone.localdate().year)
            )
        errors = []
        student = Student.objects.filter(
            registration_number__iexact=raw_registration,
            is_active=True,
        ).first() if raw_registration else None
        if not raw_registration:
            errors.append("Registration number is required.")
        elif not student:
            errors.append("Unknown or inactive registration number.")
        if not subject:
            errors.append("Subject is required.")
        elif len(subject) > 100:
            errors.append("Subject must not exceed 100 characters.")
        if not term:
            errors.append("Term is required.")
        elif len(term) > 60:
            errors.append("Term must not exceed 60 characters.")
        academic_year = _parse_academic_year(raw_year)
        if academic_year is None:
            errors.append("Year must be a valid academic year.")
        elif academic_year < 2000 or academic_year > timezone.localdate().year + 1:
            errors.append(
                f"Year must be between 2000 and {timezone.localdate().year + 1}."
            )
        if not student_class and student:
            student_class = student.student_class
        if len(student_class) > 50:
            errors.append("Year of study must not exceed 50 characters.")
        try:
            marks = Decimal(str(item.get("marks", "")).strip())
            if not marks.is_finite() or marks < 0 or marks > 100:
                errors.append("Marks must be between 0 and 100.")
            elif marks.as_tuple().exponent < -2:
                errors.append("Marks may have no more than two decimal places.")
        except (InvalidOperation, ValueError):
            marks = None
            errors.append("Marks must be a number from 0 to 100.")
        if student and subject and term and academic_year is not None:
            key = (student.pk, subject.casefold(), term.casefold(), academic_year)
            if key in seen:
                errors.append("Duplicate row in this file.")
            elif StudentResult.objects.filter(
                student=student,
                subject__iexact=subject,
                term__iexact=term,
                academic_year=academic_year,
            ).exists():
                errors.append("This result already exists.")
            if not errors:
                seen.add(key)
        prepared.append(
            {
                "row_number": item.get("row_number"),
                "regno": raw_registration,
                "student_name": student.full_name if student else "",
                "subject": subject,
                "marks": str(marks) if marks is not None else str(item.get("marks", "")),
                "term": term,
                "academic_year": str(academic_year) if academic_year is not None else raw_year,
                "student_class": student_class,
                "errors": errors,
                "valid": not errors,
            }
        )
    return prepared


@api_view(["POST"])
@permission_classes([IsSchoolAdmin])
def preview_result_import(request):
    try:
        raw_rows = _request_import_rows(request)
    except ValueError as error:
        return _admin_error(str(error))
    rows = _check_import_rows(raw_rows)
    return Response(
        {
            "rows": rows,
            "valid_count": sum(row["valid"] for row in rows),
            "invalid_count": sum(not row["valid"] for row in rows),
        }
    )


def _check_teacher_import_rows(teacher, rows):
    for row in rows:
        if not row["valid"]:
            continue
        student = Student.objects.select_related("user").filter(
            registration_number__iexact=row["regno"],
            is_active=True,
            user__is_active=True,
        ).first()
        if student is None:
            continue
        errors = []
        if (
            not student.student_class
            or not _teacher_has_class(teacher, student.student_class)
        ):
            errors.append("You can only import results for students in your assigned classes.")
        if (
            row["student_class"]
            and row["student_class"].casefold()
            != student.student_class.casefold()
        ):
            errors.append("Year of study must match the student's current class.")
        if errors:
            row["errors"].extend(errors)
            row["valid"] = False
        else:
            row["student_class"] = student.student_class
    return rows


@api_view(["POST"])
@permission_classes([IsTeacher])
def teacher_preview_result_import(request):
    try:
        raw_rows = _request_import_rows(request)
    except ValueError as error:
        return _admin_error(str(error))
    rows = _check_teacher_import_rows(
        request.user,
        _check_import_rows(raw_rows),
    )
    return Response({
        "rows": rows,
        "valid_count": sum(row["valid"] for row in rows),
        "invalid_count": sum(not row["valid"] for row in rows),
    })


@api_view(["POST"])
@permission_classes([IsTeacher])
def teacher_confirm_result_import(request):
    rows = request.data.get("rows")
    if (
        not isinstance(rows, list)
        or not rows
        or len(rows) > MAX_IMPORT_ROWS
        or any(not isinstance(row, dict) for row in rows)
    ):
        return _admin_error("Choose one or more previewed rows to import.")
    checked = _check_teacher_import_rows(
        request.user,
        _check_import_rows(rows),
    )
    imported = 0
    skipped = 0
    for index, row in enumerate(checked):
        selected = bool(rows[index].get("selected", True))
        if not row["valid"] or not selected:
            skipped += 1
            continue
        student = Student.objects.filter(
            registration_number__iexact=row["regno"],
            is_active=True,
            user__is_active=True,
        ).first()
        if (
            student is None
            or not student.student_class
            or not _teacher_has_class(request.user, student.student_class)
            or row["student_class"].casefold() != student.student_class.casefold()
        ):
            skipped += 1
            continue
        try:
            with transaction.atomic():
                StudentResult.objects.create(
                    student=student,
                    subject=row["subject"],
                    marks=Decimal(row["marks"]),
                    term=row["term"],
                    academic_year=int(row["academic_year"]),
                    student_class=student.student_class,
                )
            imported += 1
        except IntegrityError:
            skipped += 1
    ResultImport.objects.create(
        uploaded_by=request.user,
        imported_count=imported,
        skipped_count=skipped,
    )
    return Response({"imported": imported, "skipped": skipped})


@api_view(["POST"])
@permission_classes([IsSchoolAdmin])
def confirm_result_import(request):
    rows = request.data.get("rows")
    if (
        not isinstance(rows, list)
        or not rows
        or len(rows) > MAX_IMPORT_ROWS
        or any(not isinstance(row, dict) for row in rows)
    ):
        return _admin_error("Choose one or more previewed rows to import.")
    checked = _check_import_rows(rows)
    imported = 0
    skipped = 0
    for index, row in enumerate(checked):
        selected = bool(rows[index].get("selected", True))
        if not row["valid"] or not selected:
            skipped += 1
            continue
        student = Student.objects.get(
            registration_number__iexact=row["regno"], is_active=True
        )
        try:
            with transaction.atomic():
                StudentResult.objects.create(
                    student=student,
                    subject=row["subject"],
                    marks=Decimal(row["marks"]),
                    term=row["term"],
                    academic_year=int(row["academic_year"]),
                    student_class=row["student_class"],
                )
            imported += 1
        except IntegrityError:
            skipped += 1
    ResultImport.objects.create(
        uploaded_by=request.user,
        imported_count=imported,
        skipped_count=skipped,
    )
    return Response({"imported": imported, "skipped": skipped})


@api_view(["GET"])
@permission_classes([IsSchoolAdmin])
def admin_dashboard(request):
    subject_averages = (
        StudentResult.objects.values("subject")
        .annotate(average=Avg("marks"))
        .order_by("subject")
    )
    return Response(
        {
            "total_students": Student.objects.filter(is_active=True).count(),
            "results_uploaded": StudentResult.objects.count(),
            "recent_imports_count": ResultImport.objects.filter(
                created_at__gte=timezone.now() - timedelta(days=30)
            ).count(),
            "recent_imports": [
                {
                    "id": item.pk,
                    "imported": item.imported_count,
                    "skipped": item.skipped_count,
                    "created_at": item.created_at,
                }
                for item in ResultImport.objects.all()[:5]
            ],
            "average_by_subject": [
                {"subject": item["subject"], "average": round(float(item["average"]), 2)}
                for item in subject_averages
            ],
        }
    )


def _access_request_payload(access_request):
    teacher_name = (
        access_request.teacher.get_full_name()
        or access_request.teacher.get_username()
    )
    return {
        "id": access_request.pk,
        "teacher_name": teacher_name,
        "username": access_request.teacher.get_username(),
        "student_class": access_request.student_class,
        "status": access_request.status,
        "requested_at": access_request.requested_at,
    }


def _validated_teacher_class_subjects(raw_assignments, assigned_classes):
    allowed_classes = {
        student_class.casefold(): student_class
        for student_class in assigned_classes
    }
    if not isinstance(raw_assignments, list):
        return None, {"detail": "Class subjects must be supplied as a list."}

    parsed = {}
    for row in raw_assignments:
        if not isinstance(row, dict):
            return None, {"detail": "Each class subject entry must be an object."}
        student_class = " ".join(str(row.get("student_class", "")).split())
        class_key = student_class.casefold()
        if class_key not in allowed_classes:
            return None, {
                "detail": "Subjects can only be assigned to the teacher's assigned classes."
            }
        if class_key in parsed:
            return None, {"detail": "A class can only appear once in subject assignments."}

        subjects = row.get("subjects")
        if not isinstance(subjects, list):
            return None, {"detail": f"Subjects for {student_class} must be a list."}
        normalized_subjects = []
        seen_subjects = set()
        for raw_subject in subjects:
            if not isinstance(raw_subject, str):
                return None, {"detail": "Subject names must be text."}
            subject = " ".join(raw_subject.split())
            subject_key = subject.casefold()
            if not subject or len(subject) > 100:
                return None, {
                    "detail": "Each subject must contain 1–100 characters."
                }
            if subject_key in seen_subjects:
                return None, {
                    "detail": f"Subject names for {student_class} must be unique."
                }
            normalized_subjects.append(subject)
            seen_subjects.add(subject_key)
        parsed[class_key] = (allowed_classes[class_key], normalized_subjects)

    if set(parsed) != set(allowed_classes):
        return None, {
            "detail": "Provide a subject list for every assigned class."
        }
    return parsed, None


def _teacher_subject_performance():
    return {
        (item["student_class_key"], item["subject_key"]): {
            "average_marks": round(float(item["average"]), 2),
            "result_count": item["result_count"],
        }
        for item in StudentResult.objects.order_by()
        .values(
            student_class_key=Lower("student_class"),
            subject_key=Lower("subject"),
        )
        .annotate(average=Avg("marks"), result_count=Count("pk"))
    }


def _teacher_payload(teacher, subject_performance):
    class_assignments = []
    for assignment in teacher.teaching_assignments.all():
        subjects = []
        for subject_assignment in assignment.subject_assignments.all():
            performance = subject_performance.get(
                (assignment.student_class.casefold(), subject_assignment.subject.casefold()),
                {"average_marks": None, "result_count": 0},
            )
            subjects.append({
                "subject": subject_assignment.subject,
                **performance,
            })
        class_assignments.append({
            "student_class": assignment.student_class,
            "subjects": subjects,
        })

    return {
        "id": teacher.pk,
        "username": teacher.get_username(),
        "name": teacher.get_full_name() or teacher.get_username(),
        "email": teacher.email,
        "is_active": teacher.is_active,
        "date_joined": teacher.date_joined,
        "profile_photo_url": account_photo_url(teacher),
        "assigned_classes": [
            assignment.student_class
            for assignment in teacher.teaching_assignments.all()
        ],
        "class_assignments": class_assignments,
    }


@api_view(["GET", "POST", "PATCH"])
@permission_classes([IsSchoolAdmin])
def headmaster_teachers(request):
    teacher_group, _ = Group.objects.get_or_create(name=TEACHER_GROUP)
    if request.method == "GET":
        teachers = (
            User.objects.filter(groups=teacher_group)
            .prefetch_related("teaching_assignments__subject_assignments")
            .order_by("first_name", "username")
            .distinct()
        )
        subject_performance = _teacher_subject_performance()
        return Response([
            _teacher_payload(teacher, subject_performance)
            for teacher in teachers
        ])

    data = request.data
    if request.method == "PATCH":
        teacher_id = data.get("id")
        try:
            teacher = User.objects.get(pk=teacher_id, groups=teacher_group)
        except (User.DoesNotExist, TypeError, ValueError):
            return _admin_error("Teacher account not found.", status.HTTP_404_NOT_FOUND)

        assignments = list(
            TeacherClassAssignment.objects.filter(teacher=teacher)
        )
        class_subjects, error = _validated_teacher_class_subjects(
            data.get("class_subjects"),
            [assignment.student_class for assignment in assignments],
        )
        if error:
            return _admin_error(error["detail"])

        with transaction.atomic():
            for assignment in assignments:
                subjects = class_subjects[assignment.student_class.casefold()][1]
                assignment.subject_assignments.all().delete()
                TeacherClassSubjectAssignment.objects.bulk_create([
                    TeacherClassSubjectAssignment(
                        class_assignment=assignment,
                        subject=subject,
                    )
                    for subject in subjects
                ])

        teacher = User.objects.prefetch_related(
            "teaching_assignments__subject_assignments"
        ).get(pk=teacher.pk)
        return Response(_teacher_payload(teacher, _teacher_subject_performance()))

    for field in ("username", "full_name", "email"):
        value = data.get(field)
        if value is not None and not isinstance(value, str):
            return _admin_field_error(field, "Enter text for this field.")
    username = (data.get("username") or "").strip()
    full_name = " ".join((data.get("full_name") or "").split())
    email = (data.get("email") or "").strip()
    profile_photo = request.FILES.get("profile_photo")
    if profile_photo:
        try:
            validate_profile_image(profile_photo)
        except ValidationError as error:
            return _admin_field_error("profile_photo", error.messages[0])
    raw_classes = data.get("assigned_classes", [])
    if isinstance(raw_classes, str):
        raw_classes = raw_classes.split(",")
    if not isinstance(raw_classes, list):
        return _admin_field_error(
            "assigned_classes",
            "Assigned classes must be a list of class names.",
        )
    if any(not isinstance(raw_class, str) for raw_class in raw_classes):
        return _admin_field_error("assigned_classes", "Class names must be text.")
    assigned_classes = []
    seen_classes = set()
    for raw_class in raw_classes:
        class_name = " ".join(str(raw_class).split())
        normalized_class = class_name.casefold()
        if class_name and normalized_class not in seen_classes:
            assigned_classes.append(class_name)
            seen_classes.add(normalized_class)

    if not username or len(username) > 150:
        return _admin_field_error("username", "Enter a username of 1–150 characters.")
    if not full_name or len(full_name) > 150:
        return _admin_field_error("full_name", "Enter a teacher name of 1–150 characters.")
    if User.objects.filter(username__iexact=username).exists():
        return _admin_field_error(
            "username",
            "That username is already in use.",
            status.HTTP_409_CONFLICT,
        )
    if email:
        try:
            validate_email(email)
        except ValidationError:
            return _admin_field_error("email", "Enter a valid email address.")
    if any(len(class_name) > 50 for class_name in assigned_classes):
        return _admin_field_error(
            "assigned_classes",
            "Class names must not exceed 50 characters.",
        )
    class_subjects = None
    if "class_subjects" in data:
        raw_class_subjects = data["class_subjects"]
        if isinstance(raw_class_subjects, str):
            try:
                raw_class_subjects = json.loads(raw_class_subjects)
            except json.JSONDecodeError:
                return _admin_field_error(
                    "class_subjects",
                    "Class subjects must be valid JSON data.",
                )
        class_subjects, error = _validated_teacher_class_subjects(
            raw_class_subjects, assigned_classes
        )
        if error:
            return _admin_field_error("class_subjects", error["detail"])

    temporary_password = secrets.token_urlsafe(12)
    teacher = User(username=username, first_name=full_name, email=email)
    try:
        validate_password(temporary_password, teacher)
    except ValidationError as error:
        return Response(
            {
                "detail": " ".join(error.messages),
                "field": "password",
                "password": error.messages,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        with transaction.atomic():
            teacher.set_password(temporary_password)
            teacher.is_staff = False
            teacher.save()
            teacher.groups.add(teacher_group)
            if profile_photo:
                _save_profile_photo(teacher, profile_photo)
            for class_name in assigned_classes:
                assignment = TeacherClassAssignment.objects.create(
                    teacher=teacher,
                    student_class=class_name,
                )
                if class_subjects is not None:
                    subject_names = class_subjects[class_name.casefold()][1]
                    TeacherClassSubjectAssignment.objects.bulk_create([
                        TeacherClassSubjectAssignment(
                            class_assignment=assignment,
                            subject=subject,
                        )
                        for subject in subject_names
                    ])
    except IntegrityError:
        return _admin_error("That username is already in use.", status.HTTP_409_CONFLICT)

    teacher = User.objects.prefetch_related(
        "teaching_assignments__subject_assignments"
    ).get(pk=teacher.pk)
    response_data = _teacher_payload(teacher, _teacher_subject_performance())
    response_data["temporary_password"] = temporary_password
    return Response(response_data, status=status.HTTP_201_CREATED)


@api_view(["GET", "PATCH"])
@permission_classes([IsSchoolAdmin])
def headmaster_class_access_requests(request):
    if request.method == "GET":
        pending_requests = (
            TeacherClassAccessRequest.objects.filter(status="pending")
            .select_related("teacher")
        )
        return Response([
            _access_request_payload(access_request)
            for access_request in pending_requests
        ])

    request_id = request.data.get("id")
    decision = request.data.get("status")
    if decision not in ("approved", "rejected"):
        return _admin_error("Choose whether to approve or reject this request.")
    try:
        with transaction.atomic():
            access_request = (
                TeacherClassAccessRequest.objects.select_for_update()
                .select_related("teacher")
                .get(pk=request_id, status="pending")
            )
            if decision == "approved" and not _teacher_has_class(
                access_request.teacher, access_request.student_class
            ):
                TeacherClassAssignment.objects.create(
                    teacher=access_request.teacher,
                    student_class=access_request.student_class,
                )
            access_request.status = decision
            access_request.reviewed_by = request.user
            access_request.reviewed_at = timezone.now()
            access_request.save(
                update_fields=["status", "reviewed_by", "reviewed_at"]
            )
    except (TeacherClassAccessRequest.DoesNotExist, ValueError, TypeError):
        return _admin_error("Pending access request not found.", status.HTTP_404_NOT_FOUND)

    return Response(_access_request_payload(access_request))


@api_view(["GET"])
@permission_classes([IsTeacher])
def teacher_dashboard(request):
    results = StudentResult.objects.select_related("student").order_by(
        "-academic_year", "term", "student__full_name", "subject"
    )
    available_classes = (
        Student.objects.filter(is_active=True, student_class__gt="")
        .order_by("student_class")
        .values_list("student_class", flat=True)
        .distinct()
    )
    access_requests = TeacherClassAccessRequest.objects.filter(
        teacher=request.user
    )
    return Response({
        "name": request.user.get_full_name() or request.user.username,
        "profile_photo_url": account_photo_url(request.user),
        "assigned_classes": _class_names_for_teacher(request.user),
        "available_classes": list(available_classes),
        "results": StudentResultSerializer(results, many=True).data,
        "access_requests": [
            _access_request_payload(item)
            for item in access_requests.select_related("teacher")
        ],
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def public_school_leaders(request):
    leaders = SchoolLeader.objects.all()
    serializer = SchoolLeaderSerializer(
        leaders,
        many=True,
        context={"request": request},
    )
    return Response(serializer.data)


@api_view(["GET"])
@permission_classes([IsTeacher])
def teacher_students(request):
    student_class = " ".join(str(request.query_params.get("class", "")).split())
    if not student_class or not _teacher_has_class(request.user, student_class):
        return _admin_error(
            "Choose one of your assigned classes to find students.",
            status.HTTP_403_FORBIDDEN,
        )
    query = " ".join(str(request.query_params.get("q", "")).split())
    students = Student.objects.filter(
        is_active=True,
        student_class__iexact=student_class,
    )
    if query:
        students = students.filter(
            Q(full_name__icontains=query)
            | Q(registration_number__icontains=query)
        )
    return Response(list(students.order_by("full_name").values(
        "id", "registration_number", "full_name", "student_class"
    )))


@api_view(["GET", "POST"])
@permission_classes([IsTeacher])
def teacher_results(request):
    if request.method == "GET":
        results = StudentResult.objects.select_related("student").order_by(
            "-academic_year", "term", "student__full_name", "subject"
        )
        return Response(StudentResultSerializer(results, many=True).data)

    registration_number = str(
        request.data.get("registration_number", request.data.get("regno", ""))
    ).strip()
    student = Student.objects.filter(
        registration_number__iexact=registration_number,
        is_active=True,
        user__is_active=True,
    ).first()
    if student is None:
        return _admin_error("Select an active student using a valid registration number.")
    if (
        not student.student_class
        or not _teacher_has_class(request.user, student.student_class)
    ):
        return _admin_error(
            "You can only add results for students in your assigned classes.",
            status.HTTP_403_FORBIDDEN,
        )
    values, error = _validated_result(student, request.data)
    if error:
        return Response(error, status=status.HTTP_400_BAD_REQUEST)
    values["student_class"] = student.student_class
    try:
        result = StudentResult.objects.create(**values)
    except IntegrityError:
        return _admin_error(
            "A result for this subject, term and academic year already exists."
        )
    return Response(
        StudentResultSerializer(result).data,
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "POST"])
@permission_classes([IsTeacher])
def teacher_class_access_requests(request):
    if request.method == "GET":
        access_requests = TeacherClassAccessRequest.objects.filter(
            teacher=request.user
        )
        return Response([
            _access_request_payload(item)
            for item in access_requests.select_related("teacher")
        ])

    student_class = " ".join(str(request.data.get("student_class", "")).split())
    if not student_class or len(student_class) > 50:
        return _admin_error("Enter a valid class name.")
    if not Student.objects.filter(
        is_active=True, student_class__iexact=student_class
    ).exists():
        return _admin_error("Choose a class that currently has active students.")
    if _teacher_has_class(request.user, student_class):
        return _admin_error("You already have result-entry access to this class.")

    try:
        access_request = TeacherClassAccessRequest.objects.create(
            teacher=request.user,
            student_class=student_class,
        )
    except IntegrityError:
        return _admin_error(
            "You already have a pending request for this class.",
            status.HTTP_409_CONFLICT,
        )
    return Response(
        _access_request_payload(access_request),
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "POST", "PATCH"])
@permission_classes([IsSchoolAdmin])
def admin_school_info(request):
    info = SchoolInfo.objects.first()
    if request.method == "GET":
        return Response({
            "configured": info is not None,
            "info": SchoolInfoSerializer(info, context={"request": request}).data
            if info else None,
        })

    if request.method == "POST":
        if info is not None:
            return _admin_error(
                "School information already exists. Update the existing record.",
                status.HTTP_409_CONFLICT,
            )
        serializer = SchoolInfoSerializer(
            data=request.data, context={"request": request}
        )
    else:
        if info is None:
            return _admin_error(
                "School information has not been created yet.",
                status.HTTP_404_NOT_FOUND,
            )
        serializer = SchoolInfoSerializer(
            info,
            data=request.data,
            partial=True,
            context={"request": request},
        )

    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    instance = serializer.save()
    return Response(
        SchoolInfoSerializer(instance, context={"request": request}).data,
        status=status.HTTP_201_CREATED if request.method == "POST" else status.HTTP_200_OK,
    )


class AdminSchoolLeaderListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = SchoolLeaderSerializer
    queryset = SchoolLeader.objects.all()


class AdminSchoolLeaderDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = SchoolLeaderSerializer
    queryset = SchoolLeader.objects.all()


class AdminHeroSlideListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = HeroSlideSerializer
    queryset = HeroSlide.objects.all()


class AdminHeroSlideDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = HeroSlideSerializer
    queryset = HeroSlide.objects.all()


class AdminExamDocumentListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = ExamResultSerializer
    queryset = ExamResult.objects.all()


class AdminExamDocumentDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = ExamResultSerializer
    queryset = ExamResult.objects.all()


class AdminEventListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = EventSerializer
    queryset = Event.objects.all()


class AdminEventDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = EventSerializer
    queryset = Event.objects.all()


class AdminFeedbackListView(generics.ListAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = ParentFeedbackSerializer
    queryset = ParentFeedback.objects.all()


class AdminFeedbackDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsSchoolAdmin]
    serializer_class = ParentFeedbackSerializer
    queryset = ParentFeedback.objects.all()
