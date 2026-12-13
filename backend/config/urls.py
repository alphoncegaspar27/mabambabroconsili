from django.urls import include, path, re_path
from django.contrib import admin
from django.views.generic import RedirectView
from django.conf import settings
from django.views.static import serve


urlpatterns = [
    path("kuku/", RedirectView.as_view(url="/admin", permanent=False)),
    path("django-admin/", admin.site.urls),
    path("api/", include("mabamba.urls")),
]

urlpatterns += [
    re_path(
        r"^static/(?P<path>.*)$",
        serve,
        {"document_root": settings.STATIC_ROOT},
    ),
    re_path(
        r"^media/(?P<path>.*)$",
        serve,
        {"document_root": settings.MEDIA_ROOT},
    ),
]
