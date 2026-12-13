from django.shortcuts import render

from rest_framework.permissions import AllowAny
from rest_framework.decorators import api_view, permission_classes
from rest_framework import generics
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .models import (
    SchoolInfo,
    HeroSlide,
    ExamResult,
    Event,
    ParentFeedback,
)

from .serializers import (
    SchoolInfoSerializer,
    HeroSlideSerializer,
    ExamResultSerializer,
    EventSerializer,
    ParentFeedbackSerializer,
    ParentFeedbackSubmissionSerializer,
)


@api_view(["GET"])
@permission_classes([AllowAny])
def school_info(request):
    info = SchoolInfo.objects.first()

    if info is None:
        return Response(
            {"detail": "School information is right unto you soon as possible......"},
            status=status.HTTP_404_NOT_FOUND,
        )

    serializer = SchoolInfoSerializer(
        info,
        context={"request": request},
    )
    return Response(serializer.data)


class HeroSlideListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = HeroSlideSerializer

    def get_queryset(self):
        return HeroSlide.objects.filter(is_active=True).order_by(
            "order", "id"
        )


class ExamResultListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = ExamResultSerializer

    def get_queryset(self):
        queryset = ExamResult.objects.filter(is_published=True)

        level = self.request.query_params.get("level")
        form_level = self.request.query_params.get("form_level")
        year = self.request.query_params.get("year")

        if level in ("O_LEVEL", "A_LEVEL"):
            queryset = queryset.filter(level=level)

        if form_level and form_level.isdigit():
            queryset = queryset.filter(form_level=int(form_level))

        if year and year.isdigit():
            queryset = queryset.filter(year=int(year))

        return queryset


class EventListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = EventSerializer

    def get_queryset(self):
        return Event.objects.filter(
            is_published=True
        ).order_by("event_date", "id")


class EventDetailView(generics.RetrieveAPIView):
    permission_classes = [AllowAny]
    serializer_class = EventSerializer

    def get_queryset(self):
        return Event.objects.filter(is_published=True)


class ParentFeedbackSubmissionView(generics.CreateAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    queryset = ParentFeedback.objects.all()
    serializer_class = ParentFeedbackSubmissionSerializer
    def perform_create(self, serializer):
        serializer.save(is_approved=False) 

class ApprovedFeedbackListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = ParentFeedbackSerializer

    def get_queryset(self):
        return ParentFeedback.objects.filter(
            is_approved=True
        ).order_by("-submitted_at")
