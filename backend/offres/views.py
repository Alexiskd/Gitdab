import secrets

from django.conf import settings
from django.http import FileResponse, HttpResponse, HttpResponseRedirect, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from . import ft


def _error(e):
    return JsonResponse({"error": str(e)}, status=e.status if 400 <= e.status < 600 else 502)


# ----------------------------------------------------------------- offres
@require_GET
def offres_search(request):
    try:
        data = ft.search(
            mots_cles=request.GET.get("q", "").strip(),
            departement=request.GET.get("departement", "").strip(),
            type_contrat=request.GET.get("contrat", "").strip(),
            page=max(int(request.GET.get("page", 0) or 0), 0),
        )
    except ft.FTError as e:
        return _error(e)
    return JsonResponse(data)


@require_GET
def offres_eligibles(request):
    try:
        data = ft.eligibles(
            mots_cles=request.GET.get("q", "").strip(),
            departement=request.GET.get("departement", "").strip(),
            type_contrat=request.GET.get("contrat", "").strip(),
        )
    except ft.FTError as e:
        return _error(e)
    return JsonResponse(data)


@require_GET
def offre_detail(request, offre_id):
    try:
        return JsonResponse(ft.detail(offre_id))
    except ft.FTError as e:
        return _error(e)


# ------------------------------------------------- France Travail Connect
def _redirect_uri(request):
    return settings.FT_REDIRECT_URI or request.build_absolute_uri("/api/auth/callback")


@require_GET
def auth_login(request):
    if not ft.CLIENT_ID or not ft.CLIENT_SECRET:
        return HttpResponseRedirect("/?auth_error=config")
    state, nonce = secrets.token_urlsafe(16), secrets.token_urlsafe(16)
    request.session["ft_state"] = state
    return HttpResponseRedirect(ft.connect_authorize_url(_redirect_uri(request), state, nonce))


@require_GET
def auth_callback(request):
    if request.GET.get("error"):
        return HttpResponseRedirect(f"/?auth_error={request.GET['error']}")
    if request.GET.get("state") != request.session.pop("ft_state", None):
        return HttpResponseRedirect("/?auth_error=state")
    try:
        token = ft.connect_exchange(request.GET.get("code", ""), _redirect_uri(request))
        info = ft.connect_userinfo(token)
    except ft.FTError:
        return HttpResponseRedirect("/?auth_error=france_travail")
    request.session["user"] = {
        "prenom": info.get("given_name", ""),
        "nom": info.get("family_name", ""),
        "email": info.get("email", ""),
    }
    return HttpResponseRedirect("/")


@require_GET
def auth_me(request):
    return JsonResponse({"user": request.session.get("user")})


@csrf_exempt
@require_POST
def auth_logout(request):
    request.session.flush()
    return JsonResponse({"ok": True})


# ---------------------------------------------------------------- frontend
def spa(request):
    index = settings.FRONTEND_DIST / "index.html"
    if index.exists():
        return FileResponse(open(index, "rb"), content_type="text/html")
    return HttpResponse("Frontend non compilé : lance `npm run build` dans frontend/.", status=503)
