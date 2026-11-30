import hmac
import json
from functools import wraps

from django.conf import settings
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from pathlib import Path

from .runner import BUREAU, EXTENSIONS, bureau, machine


def _body(request):
    try:
        return json.loads(request.body or "{}")
    except ValueError:
        return {}


def protege(view):
    """La machine contient ta session France Travail : accès par mot de passe uniquement."""

    @wraps(view)
    def wrapper(request, *a, **kw):
        if not settings.VM_PASSWORD:
            return JsonResponse({"error": "VM_PASSWORD non configuré sur le serveur."}, status=503)
        if not request.session.get("vm_ok"):
            return JsonResponse({"error": "Mot de passe requis."}, status=401)
        return view(request, *a, **kw)

    return wrapper


@csrf_exempt
@require_POST
def login(request):
    pwd = str(_body(request).get("password", ""))
    if settings.VM_PASSWORD and hmac.compare_digest(pwd, settings.VM_PASSWORD):
        request.session["vm_ok"] = True
        return JsonResponse({"ok": True})
    return JsonResponse({"error": "Mot de passe incorrect."}, status=401)


@require_GET
def check(request):
    return JsonResponse({"ok": bool(request.session.get("vm_ok")), "configured": bool(settings.VM_PASSWORD)})


@require_GET
@protege
def status(request):
    return JsonResponse(machine.status())


@require_GET
@protege
def screen(request):
    if not machine.screen:
        return HttpResponse(status=204)
    resp = HttpResponse(machine.screen, content_type="image/jpeg")
    resp["Cache-Control"] = "no-store"
    return resp


@csrf_exempt
@require_POST
@protege
def power(request):
    if _body(request).get("on"):
        machine.start()
    else:
        machine.stop()
    return JsonResponse(machine.status())


@csrf_exempt
@require_POST
@protege
def command(request):
    d = _body(request)
    cmd = d.get("cmd")
    try:
        if cmd == "click":
            machine.send("click", x=min(max(float(d["x"]), 0), 1), y=min(max(float(d["y"]), 0), 1))
        elif cmd == "type":
            machine.send("type", text=str(d.get("text", ""))[:500])
        elif cmd == "key":
            key = str(d.get("key", ""))
            if key not in {"Enter", "Backspace", "Tab", "Escape", "ArrowDown", "ArrowUp"}:
                return JsonResponse({"error": "Touche non autorisée."}, status=400)
            machine.send("key", key=key)
        elif cmd == "scroll":
            machine.send("scroll", dy=max(min(int(d.get("dy", 0)), 3000), -3000))
        elif cmd == "goto":
            machine.send("goto", url=str(d.get("url", "")))
        elif cmd in ("back", "reload"):
            machine.send(cmd)
        elif cmd == "bot":
            mode = "auto" if d.get("mode") == "auto" else "dry-run"
            machine.send(
                "bot",
                q=str(d.get("q", "")),
                lieu=str(d.get("lieu", "")),
                max_offres=max(1, min(int(d.get("max", 20)), 100)),
                smic=float(d.get("smic", 12.31)),
                mode=mode,
                cv=Path(str(d.get("cv", ""))).name,
            )
        elif cmd == "bot_stop":
            machine.bot_stop.set()
        else:
            return JsonResponse({"error": "Commande inconnue."}, status=400)
    except (RuntimeError, ValueError, KeyError) as e:
        return JsonResponse({"error": str(e)}, status=409)
    return JsonResponse({"ok": True})


@csrf_exempt
@protege
def bureau_view(request):
    """GET : liste du Bureau. POST (multipart « file ») : dépôt. DELETE ?nom= : suppression."""
    if request.method == "POST":
        f = request.FILES.get("file")
        if not f:
            return JsonResponse({"error": "Aucun fichier."}, status=400)
        nom = Path(f.name).name
        if Path(nom).suffix.lower() not in EXTENSIONS:
            return JsonResponse({"error": "Formats acceptés : PDF, DOC, DOCX, ODT."}, status=400)
        if f.size > 5 * 1024 * 1024:
            return JsonResponse({"error": "Fichier trop lourd (5 Mo max)."}, status=400)
        BUREAU.mkdir(parents=True, exist_ok=True)
        with open(BUREAU / nom, "wb") as out:
            for chunk in f.chunks():
                out.write(chunk)
    elif request.method == "DELETE":
        cible = BUREAU / Path(request.GET.get("nom", "")).name
        if cible.is_file():
            cible.unlink()
    return JsonResponse({"fichiers": bureau()})
