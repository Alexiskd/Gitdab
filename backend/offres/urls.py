from django.urls import path

from . import views

urlpatterns = [
    path("offres/", views.offres_search),
    path("offres/eligibles/", views.offres_eligibles),
    path("offres/<str:offre_id>/", views.offre_detail),
    path("auth/login", views.auth_login),
    path("auth/callback", views.auth_callback),
    path("auth/me", views.auth_me),
    path("auth/logout", views.auth_logout),
]
