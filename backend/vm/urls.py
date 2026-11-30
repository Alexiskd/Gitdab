from django.urls import path

from . import views

urlpatterns = [
    path("login", views.login),
    path("check", views.check),
    path("status", views.status),
    path("screen.jpg", views.screen),
    path("power", views.power),
    path("cmd", views.command),
    path("bureau", views.bureau_view),
]
