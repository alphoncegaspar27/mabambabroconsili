from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower
from django.core.validators import MaxValueValidator, MinValueValidator
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.utils import timezone
import uuid

from PIL import Image, UnidentifiedImageError

from .storage import PrivateProfileStorage


PROFILE_PHOTO_MAX_SIZE = 5 * 1024 * 1024


def validate_profile_image(image):
    extension = image.name.rpartition(".")[2].casefold()
    if extension not in {"jpg", "jpeg", "png", "webp"}:
        raise ValidationError("Use a JPG, PNG, or WebP image.")
    if image.size > PROFILE_PHOTO_MAX_SIZE:
        raise ValidationError("The image must not exceed 5 MB.")

    try:
        image.seek(0)
        with Image.open(image) as uploaded_image:
            uploaded_image.verify()
    except (
        Image.DecompressionBombError,
        OSError,
        UnidentifiedImageError,
        ValueError,
    ) as error:
        raise ValidationError("Upload a valid image file.") from error
    finally:
        image.seek(0)


def private_profile_photo_path(profile, filename):
    extension = filename.rpartition(".")[2].lower()
    return f"users/{profile.user_id}/{uuid.uuid4().hex}.{extension}"


def current_academic_year():
    return timezone.localdate().year


class SchoolInfo(models.Model):
    name = models.CharField(
        max_length=200,
        default="Bonconscili Mabamba Girls Secondary School",
    )
    history = models.TextField(blank=True)
    motto = models.CharField(max_length=255, blank=True)
    vision = models.TextField(blank=True)
    mission = models.TextField(blank=True)
    core_values = models.TextField(blank=True)

    address = models.CharField(max_length=255, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    necta_center_number = models.CharField(max_length=50, blank=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class UserProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="account_profile",
    )
    photo = models.ImageField(
        upload_to=private_profile_photo_path,
        storage=PrivateProfileStorage(),
        blank=True,
        validators=[
            FileExtensionValidator(
                allowed_extensions=["jpg", "jpeg", "png", "webp"]
            ),
            validate_profile_image,
        ],
    )

    def __str__(self):
        return f"Profile for {self.user.get_username()}"


class SchoolLeader(models.Model):
    ROLE_HEADMASTER = "headmaster"
    ROLE_SECOND_MASTER = "second_master"
    ROLE_ACADEMIC_MASTER = "academic_master"
    ROLE_CHOICES = [
        (ROLE_HEADMASTER, "Headmaster"),
        (ROLE_SECOND_MASTER, "Second Master"),
        (ROLE_ACADEMIC_MASTER, "Academic Master"),
    ]

    role = models.CharField(max_length=30, choices=ROLE_CHOICES, unique=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    biography = models.TextField(blank=True)
    photo = models.ImageField(
        upload_to="school_leaders/",
        validators=[
            FileExtensionValidator(
                allowed_extensions=["jpg", "jpeg", "png", "webp"]
            ),
            validate_profile_image,
        ],
    )

    class Meta:
        ordering = ["role"]

    def __str__(self):
        return f"{self.get_role_display()} — {self.full_name}"


class HeroSlide(models.Model):
    title = models.CharField(max_length=200)
    subtitle = models.CharField(max_length=255, blank=True)
    image = models.ImageField(upload_to="hero_slides/",
    validators=[
        FileExtensionValidator(
            allowed_extensions=["jpg", "jpeg", "png", "webp"]
        )
    ],                          )
    is_active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)
     
    class Meta:
        ordering = ["order", "id"]
    def clean(self):
      super().clean()

      if self.image:
        if self.image.size > 5 * 1024 * 1024:
            raise ValidationError({
                "image": "The image must not exceed 5 MB."
            })

        try:
            self.image.seek(0)
            with Image.open(self.image) as img:
                img.verify()
        except Exception:
            raise ValidationError({
                "image": "Upload a valid image file."
            })
        finally:
            self.image.seek(0)
    def __str__(self):
        return self.title
    


class ExamResult(models.Model):
    LEVEL_CHOICES = [
        ("O_LEVEL", "O-Level"),
        ("A_LEVEL", "A-Level"),
    ]

    title = models.CharField(max_length=200)
    level = models.CharField(max_length=10, choices=LEVEL_CHOICES)
    form_level = models.PositiveSmallIntegerField(
        choices=[(n, f"Form {n}") for n in range(1, 7)]
    )
    exam_name = models.CharField(max_length=100)
    year = models.PositiveIntegerField()
    document = models.FileField(upload_to="results/", blank=True,
    validators=[
        FileExtensionValidator(
            allowed_extensions=["pdf"]
        )
    ],
    )
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-year", "form_level"]
    def clean(self):
     super().clean()

     if self.document:
        if self.document.size > 10 * 1024 * 1024:
            raise ValidationError({
                "document": "The PDF must not exceed 10 MB."
            })

        try:
            self.document.seek(0)
            header = self.document.read(5)
        finally:
            self.document.seek(0)

        if header != b"%PDF-":
            raise ValidationError({
                "document": "Upload a valid PDF file."
            })
    def __str__(self):
        return f"{self.title} - {self.year}"


class Event(models.Model):
    title = models.CharField(max_length=200)
    summary = models.CharField(
        "Short summary",
        max_length=500,
        blank=True,
        help_text="A brief introduction shown beside the event photo.",
    )
    description = models.TextField(blank=True)
    announcement = models.TextField(blank=True)
    image = models.ImageField(
        upload_to="events/",
        blank=True,
        validators=[
            FileExtensionValidator(
                allowed_extensions=["jpg", "jpeg", "png", "webp"]
            )
        ],
    )
    event_date = models.DateField()
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["event_date"]

    def clean(self):
        super().clean()

        if not self.image:
            return

        if self.image.size > 5 * 1024 * 1024:
            raise ValidationError({"image": "The image must not exceed 5 MB."})

        try:
            self.image.seek(0)
            with Image.open(self.image) as image:
                image.verify()
        except Exception as error:
            raise ValidationError({"image": "Upload a valid image file."}) from error
        finally:
            self.image.seek(0)

    def __str__(self):
        return self.title


class ParentFeedback(models.Model):
    name = models.CharField(max_length=150, blank=True)
    message = models.TextField()
    is_approved = models.BooleanField(default=False)
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-submitted_at"]

    def __str__(self):
        return self.name or f"Feedback #{self.pk}"


class Student(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="student_profile",
    )
    registration_number = models.CharField(
        max_length=20, unique=True, blank=True, editable=False
    )
    full_name = models.CharField(max_length=150)
    student_class = models.CharField(max_length=50, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    father_name = models.CharField(max_length=150, blank=True)
    father_phone = models.CharField(max_length=30, blank=True)
    mother_name = models.CharField(max_length=150, blank=True)
    mother_phone = models.CharField(max_length=30, blank=True)
    guardian_name = models.CharField(max_length=150, blank=True)
    guardian_relationship = models.CharField(max_length=50, blank=True)
    guardian_phone = models.CharField(max_length=30, blank=True)
    home_address = models.CharField(max_length=255, blank=True)
    region = models.CharField(max_length=100, blank=True)
    district = models.CharField(max_length=100, blank=True)
    ward_or_village = models.CharField(max_length=100, blank=True)
    kin1_name = models.CharField(max_length=150, blank=True)
    kin1_relationship = models.CharField(max_length=50, blank=True)
    kin1_phone = models.CharField(max_length=30, blank=True)
    kin1_email = models.EmailField(blank=True)
    kin1_address = models.CharField(max_length=255, blank=True)
    kin2_name = models.CharField(max_length=150, blank=True)
    kin2_relationship = models.CharField(max_length=50, blank=True)
    kin2_phone = models.CharField(max_length=30, blank=True)
    kin2_email = models.EmailField(blank=True)
    kin2_address = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True)
    must_change_password = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["registration_number"]

    def save(self, *args, **kwargs):
        self.full_name = " ".join(self.full_name.split())
        for field in (
            "father_name", "mother_name", "guardian_name",
            "guardian_relationship", "region", "district",
            "ward_or_village", "kin1_name", "kin1_relationship",
            "kin2_name", "kin2_relationship",
        ):
            value = getattr(self, field)
            if value:
                setattr(self, field, " ".join(value.split()))
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.registration_number} - {self.full_name}"


class StudentResult(models.Model):
    student = models.ForeignKey(
        Student, on_delete=models.PROTECT, related_name="results"
    )
    subject = models.CharField(max_length=100)
    marks = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    term = models.CharField(max_length=60)
    academic_year = models.PositiveSmallIntegerField(default=current_academic_year)
    student_class = models.CharField(max_length=50, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["term", "subject"]
        constraints = [
            models.UniqueConstraint(
                "student",
                Lower("subject"),
                Lower("term"),
                "academic_year",
                name="unique_student_subject_term",
            ),
        ]

    @property
    def grade(self):
        if self.marks >= 80:
            return "A"
        if self.marks >= 70:
            return "B"
        if self.marks >= 60:
            return "C"
        if self.marks >= 50:
            return "D"
        return "F"

    def __str__(self):
        return f"{self.student.registration_number}: {self.subject} ({self.term})"


class ResultImport(models.Model):
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT
    )
    imported_count = models.PositiveIntegerField(default=0)
    skipped_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class TeacherClassAssignment(models.Model):
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="teaching_assignments",
    )
    student_class = models.CharField(max_length=50)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["student_class"]
        constraints = [
            models.UniqueConstraint(
                "teacher",
                Lower("student_class"),
                name="unique_teacher_class_assignment",
            ),
        ]

    def __str__(self):
        return f"{self.teacher.get_username()} — {self.student_class}"


class TeacherClassSubjectAssignment(models.Model):
    class_assignment = models.ForeignKey(
        TeacherClassAssignment,
        on_delete=models.CASCADE,
        related_name="subject_assignments",
    )
    subject = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["subject"]
        constraints = [
            models.UniqueConstraint(
                "class_assignment",
                Lower("subject"),
                name="unique_teacher_class_subject_assignment",
            ),
        ]

    def __str__(self):
        return f"{self.class_assignment} — {self.subject}"


class TeacherClassAccessRequest(models.Model):
    STATUS_PENDING = "pending"
    STATUS_APPROVED = "approved"
    STATUS_REJECTED = "rejected"
    STATUS_CHOICES = [
        (STATUS_PENDING, "Pending"),
        (STATUS_APPROVED, "Approved"),
        (STATUS_REJECTED, "Rejected"),
    ]

    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="class_access_requests",
    )
    student_class = models.CharField(max_length=50)
    status = models.CharField(
        max_length=10, choices=STATUS_CHOICES, default=STATUS_PENDING
    )
    requested_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_class_access_requests",
    )

    class Meta:
        ordering = ["-requested_at"]
        constraints = [
            models.UniqueConstraint(
                "teacher",
                Lower("student_class"),
                condition=Q(status="pending"),
                name="unique_pending_teacher_class_request",
            ),
        ]

    def __str__(self):
        return f"{self.teacher.get_username()} — {self.student_class} ({self.status})"
