from django.urls import include, path, re_path

from offres.views import spa

urlpatterns = [
    path("api/vm/", include("vm.urls")),
    path("api/", include("offres.urls")),
    re_path(r"^(?!api/).*$", spa),
]
