from django.contrib import admin


from django.contrib import admin
from .models import (
    SchoolInfo,
    HeroSlide,
    ExamResult,
    Event,
    ParentFeedback,
)


admin.site.site_header = "Bonconscili Mabamba Girls Secondary School"
admin.site.site_title = "Mabamba School Admin"
admin.site.index_title = "School management"
admin.site.site_url = "/"


@admin.register(SchoolInfo)
class SchoolInfoAdmin(admin.ModelAdmin):
    list_display = ("name", "phone", "email", "updated_at")
    search_fields = ("name", "email")
    ordering = ("id",)

    def has_add_permission(self, request):
        return not SchoolInfo.objects.exists() and super().has_add_permission(request)

    def has_delete_permission(self, request, obj=None):
        return False

    def formfield_for_dbfield(self, db_field, request, **kwargs):
        if db_field.name == "core_values":
            kwargs["help_text"] = (
                "Enter one value per line. Optionally write each as "
                "Value: short description."
            )
        return super().formfield_for_dbfield(db_field, request, **kwargs)


@admin.register(HeroSlide)
class HeroSlideAdmin(admin.ModelAdmin):
    list_display = ("title", "is_active", "order")
    list_filter = ("is_active",)
    search_fields = ("title",)
    list_editable = ("is_active", "order")


@admin.register(ExamResult)
class ExamResultAdmin(admin.ModelAdmin):
    list_display = (
        "title", "level", "form_level", "year", "is_published"
    )
    list_filter = ("level", "form_level", "year", "is_published")
    search_fields = ("title", "exam_name")
    list_editable = ("is_published",)


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("title", "event_date", "has_image", "is_published")
    list_filter = ("is_published", "event_date")
    search_fields = ("title", "description", "announcement")
    list_editable = ("is_published",)

    @admin.display(boolean=True, description="Image uploaded")
    def has_image(self, event):
        return bool(event.image)


@admin.register(ParentFeedback)
class ParentFeedbackAdmin(admin.ModelAdmin):
    list_display = ("name", "submitted_at", "is_approved")
    list_filter = ("is_approved",)
    search_fields = ("name", "message")
    list_editable = ("is_approved",)

