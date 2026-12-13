
from rest_framework import serializers
from django.core.exceptions import ValidationError as DjangoValidationError
from .models import (
    SchoolInfo,
    HeroSlide,
    ExamResult,
    Event,
    ParentFeedback,
    SchoolLeader,
    Student,
    StudentResult,
    UserProfile,
    validate_profile_image,
)


def account_photo_url(user):
    try:
        profile = user.account_profile
    except UserProfile.DoesNotExist:
        return None
    return f"/api/portal/profile-photos/{user.pk}/" if profile.photo else None


class SchoolInfoSerializer(serializers.ModelSerializer):
    class Meta:
        model = SchoolInfo
        fields = "__all__"


class HeroSlideSerializer(serializers.ModelSerializer):
    class Meta:
        model = HeroSlide
        fields = "__all__"

    def validate_image(self, value):
        if value and value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError(
                "The image must not exceed 5 MB."
            )
        return value


class ExamResultSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamResult
        fields = "__all__"

    def validate(self, attrs):
        # Support both creating and updating records.
        level = attrs.get(
            "level",
            getattr(self.instance, "level", None),
        )
        form_level = attrs.get(
            "form_level",
            getattr(self.instance, "form_level", None),
        )
        year = attrs.get(
            "year",
            getattr(self.instance, "year", None),
        )

        # O-Level covers Forms 1–4.
        if level == "O_LEVEL" and form_level not in (1, 2, 3, 4):
            raise serializers.ValidationError({
                "form_level": "O-Level results must be for Forms 1–4."
            })

        # A-Level covers Forms 5–6.
        if level == "A_LEVEL" and form_level not in (5, 6):
            raise serializers.ValidationError({
                "form_level": "A-Level results must be for Forms 5–6."
            })

        # Reject years outside the reasonable range.
        if year is not None:
            from datetime import date

            if year < 2000 or year > date.today().year + 1:
                raise serializers.ValidationError({
                    "year": "Enter a valid examination year."
                })

        return attrs
    
    def validate_document(self, value):
        if not value:
            return value

        if value.size > 10 * 1024 * 1024:
            raise serializers.ValidationError(
                "The PDF must not exceed 10 MB."
            )

        if not value.name.lower().endswith(".pdf"):
            raise serializers.ValidationError(
                "Only PDF files are allowed."
            )

        content_type = getattr(value, "content_type", None)

        if content_type and content_type != "application/pdf":
            raise serializers.ValidationError(
                "The uploaded file must be a PDF."
            )

        position = value.tell()
        try:
            header = value.read(5)
        finally:
            value.seek(position)
        if header != b"%PDF-":
            raise serializers.ValidationError(
                "Upload a valid PDF document."
            )

        return value

class EventSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = "__all__"

    def validate_image(self, value):
        if value and value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError(
                "The image must not exceed 5 MB."
            )
        return value


class ParentFeedbackSerializer(serializers.ModelSerializer):
    class Meta:
        model = ParentFeedback
        fields = "__all__"


class SchoolLeaderSerializer(serializers.ModelSerializer):
    role_label = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = SchoolLeader
        fields = (
            "id",
            "role",
            "role_label",
            "full_name",
            "phone",
            "email",
            "biography",
            "photo",
        )

    def validate_photo(self, value):
        try:
            validate_profile_image(value)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages) from error
        return value


class ParentFeedbackSubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ParentFeedback
        fields = ("name", "message")

    def validate_name(self, value):
        name = value.strip()

        if len(name) > 150:
            raise serializers.ValidationError(
                "Name must not exceed 150 characters."
            )

        return name

    def validate_message(self, value):
        message = value.strip()

        if not message:
            raise serializers.ValidationError(
                "Please enter a feedback message."
            )

        if len(message) > 5000:
            raise serializers.ValidationError(
                "Feedback must not exceed 5000 characters."
            )

        return message


class StudentSerializer(serializers.ModelSerializer):
    profile_photo_url = serializers.SerializerMethodField()

    class Meta:
        model = Student
        fields = (
            "id",
            "registration_number",
            "full_name",
            "student_class",
            "email",
            "phone",
            "father_name",
            "father_phone",
            "mother_name",
            "mother_phone",
            "guardian_name",
            "guardian_relationship",
            "guardian_phone",
            "home_address",
            "region",
            "district",
            "ward_or_village",
            "kin1_name",
            "kin1_relationship",
            "kin1_phone",
            "kin1_email",
            "kin1_address",
            "kin2_name",
            "kin2_relationship",
            "kin2_phone",
            "kin2_email",
            "kin2_address",
            "is_active",
            "must_change_password",
            "created_at",
            "profile_photo_url",
        )
        read_only_fields = (
            "id",
            "registration_number",
            "must_change_password",
            "created_at",
            "profile_photo_url",
        )

    def get_profile_photo_url(self, student):
        return account_photo_url(student.user)


class StudentResultSerializer(serializers.ModelSerializer):
    registration_number = serializers.CharField(
        source="student.registration_number", read_only=True
    )
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    student_class = serializers.CharField(read_only=True)
    grade = serializers.CharField(read_only=True)

    class Meta:
        model = StudentResult
        fields = (
            "id",
            "registration_number",
            "student_name",
            "student_class",
            "subject",
            "marks",
            "grade",
            "term",
            "academic_year",
            "student_class",
            "created_at",
        )
