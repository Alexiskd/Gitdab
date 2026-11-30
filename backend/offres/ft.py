"""Client France Travail : API Offres d'emploi (client_credentials) + France Travail Connect (OAuth candidat)."""
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

CLIENT_ID = os.environ.get("FT_CLIENT_ID", "")
CLIENT_SECRET = os.environ.get("FT_CLIENT_SECRET", "")

# --- API partenaire (offres) ---
PARTNER_TOKEN_URL = "https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire"
OFFRES_URL = "https://api.francetravail.io/partenaire/offresdemploi/v2/offres"
OFFRES_SCOPE = "api_offresdemploiv2 o2dsoffre"

# --- France Travail Connect (candidat) : accès sur habilitation, URLs surchargeables ---
CONNECT_AUTHORIZE_URL = os.environ.get(
    "FT_CONNECT_AUTHORIZE_URL",
    "https://authentification-candidat.francetravail.fr/connexion/oauth2/authorize",
)
CONNECT_TOKEN_URL = os.environ.get(
    "FT_CONNECT_TOKEN_URL",
    "https://authentification-candidat.francetravail.fr/connexion/oauth2/access_token?realm=%2Findividu",
)
CONNECT_USERINFO_URL = os.environ.get(
    "FT_CONNECT_USERINFO_URL",
    "https://api.francetravail.io/partenaire/peconnect-individu/v1/userinfo",
)
CONNECT_SCOPE = os.environ.get(
    "FT_CONNECT_SCOPE",
    f"application_{CLIENT_ID} api_peconnect-individuv1 openid profile email",
)


class FTError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.status = status


def _request(url, data=None, headers=None, method=None):
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, headers=headers or {}, method=method)
    if body is not None:
        req.add_header("Content-Type", "application/x-www-form-urlencoded")
    req.add_header("Accept", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read()
            return resp.status, dict(resp.headers), (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        raise FTError(f"France Travail a répondu {e.code} : {detail}", e.code)
    except urllib.error.URLError as e:
        raise FTError(f"France Travail injoignable : {e.reason}")


# ---------------------------------------------------------------- offres
_token = {"value": None, "exp": 0}


def partner_token():
    if not CLIENT_ID or not CLIENT_SECRET:
        raise FTError("FT_CLIENT_ID / FT_CLIENT_SECRET manquants (voir README).", 500)
    if _token["value"] and time.time() < _token["exp"] - 60:
        return _token["value"]
    _, _, data = _request(
        PARTNER_TOKEN_URL,
        {
            "grant_type": "client_credentials",
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
            "scope": OFFRES_SCOPE,
        },
    )
    _token["value"] = data["access_token"]
    _token["exp"] = time.time() + int(data.get("expires_in", 1499))
    return _token["value"]


def _auth():
    return {"Authorization": f"Bearer {partner_token()}"}


# SMIC brut au 1er juin 2026 (métropole) — surchargeable via l'environnement
SMIC_HORAIRE = float(os.environ.get("SMIC_HORAIRE", "12.31"))

_NUM = re.compile(r"(\d+(?:[.,]\d+)?)")
_MOIS = re.compile(r"sur\s+(\d+(?:[.,]\d+)?)\s+mois", re.I)
_HEURES = re.compile(r"(\d+(?:[.,]\d+)?)\s*H", re.I)
_FORMATION_TXT = re.compile(r"\bformation\b|apprentissage|professionnalisation|alternance", re.I)


def _f(s):
    return float(s.replace(",", "."))


def salaire_horaire(o):
    """Estime le salaire horaire brut minimum de l'offre, ou None si inconnu."""
    lib = ((o.get("salaire") or {}).get("libelle") or "").strip()
    if not lib:
        return None
    m_mois = _MOIS.search(lib)
    mois = _f(m_mois.group(1)) if m_mois else 12.0
    nombres = [_f(n) for n in _NUM.findall(_MOIS.sub("", lib))]
    if not nombres:
        return None
    v = min(nombres)
    m_h = _HEURES.search(o.get("dureeTravailLibelle") or "")
    h_semaine = _f(m_h.group(1)) if m_h else 35.0
    if h_semaine <= 0:
        h_semaine = 35.0
    low = lib.lower()
    if low.startswith("horaire"):
        return v
    if low.startswith("mensuel"):
        return v * mois / (h_semaine * 52)
    if low.startswith("annuel"):
        return v / (h_semaine * 52)
    return None


def avec_formation(o):
    """Offre en alternance / formation, ou qui exige une formation (diplôme)."""
    if o.get("alternance"):
        return True
    if any((f or {}).get("exigence") == "E" for f in o.get("formations") or []):
        return True
    txt = " ".join(filter(None, [o.get("intitule"), o.get("natureContrat"), o.get("typeContratLibelle")]))
    return bool(_FORMATION_TXT.search(txt))


def simplify(o):
    contact = o.get("contact") or {}
    origine = o.get("origineOffre") or {}
    horaire = salaire_horaire(o)
    return {
        "formation": avec_formation(o),
        "salaire_horaire": round(horaire, 2) if horaire is not None else None,
        "sous_smic": horaire is not None and horaire < SMIC_HORAIRE - 0.01,
        "id": o.get("id"),
        "intitule": o.get("intitule"),
        "entreprise": (o.get("entreprise") or {}).get("nom") or "Entreprise non communiquée",
        "lieu": (o.get("lieuTravail") or {}).get("libelle"),
        "contrat": o.get("typeContratLibelle") or o.get("typeContrat"),
        "salaire": (o.get("salaire") or {}).get("libelle"),
        "date": o.get("dateCreation"),
        "description": o.get("description"),
        "url_postuler": contact.get("urlPostulation") or origine.get("urlOrigine"),
        "courriel": contact.get("courriel"),
        "url_ft": f"https://candidat.francetravail.fr/offres/recherche/detail/{o.get('id')}",
    }


def search(mots_cles="", departement="", type_contrat="", page=0, per_page=30):
    start = page * per_page
    params = {"range": f"{start}-{start + per_page - 1}"}
    if mots_cles:
        params["motsCles"] = mots_cles
    if departement:
        params["departement"] = departement
    if type_contrat:
        params["typeContrat"] = type_contrat
    status, headers, data = _request(
        f"{OFFRES_URL}/search?{urllib.parse.urlencode(params)}", headers=_auth()
    )
    if status == 204 or not data:
        return {"total": 0, "resultats": []}
    total = len(data.get("resultats", []))
    rng = headers.get("Content-Range") or headers.get("content-range") or ""
    if "/" in rng:
        try:
            total = int(rng.split("/")[-1])
        except ValueError:
            pass
    return {"total": total, "resultats": [simplify(o) for o in data.get("resultats", [])]}


def eligibles(mots_cles="", departement="", type_contrat="", max_offres=450):
    """Récupère jusqu'à max_offres offres (pages de 150) et garde : sans formation, salaire >= SMIC."""
    gardees, exclues_formation, exclues_smic, total = [], 0, 0, 0
    for page in range(max(1, max_offres // 150)):
        res = search(mots_cles, departement, type_contrat, page=page, per_page=150)
        total = res["total"]
        for o in res["resultats"]:
            if o["formation"]:
                exclues_formation += 1
            elif o["sous_smic"]:
                exclues_smic += 1
            else:
                gardees.append(o)
        if (page + 1) * 150 >= total:
            break
    return {
        "total": total,
        "analysees": len(gardees) + exclues_formation + exclues_smic,
        "exclues_formation": exclues_formation,
        "exclues_smic": exclues_smic,
        "smic_horaire": SMIC_HORAIRE,
        "resultats": gardees,
    }


def detail(offre_id):
    _, _, data = _request(f"{OFFRES_URL}/{urllib.parse.quote(offre_id)}", headers=_auth())
    return simplify(data or {})


# ---------------------------------------------------------------- connect
def connect_authorize_url(redirect_uri, state, nonce):
    params = {
        "realm": "/individu",
        "response_type": "code",
        "client_id": CLIENT_ID,
        "scope": CONNECT_SCOPE,
        "redirect_uri": redirect_uri,
        "state": state,
        "nonce": nonce,
    }
    sep = "&" if "?" in CONNECT_AUTHORIZE_URL else "?"
    return f"{CONNECT_AUTHORIZE_URL}{sep}{urllib.parse.urlencode(params)}"


def connect_exchange(code, redirect_uri):
    _, _, data = _request(
        CONNECT_TOKEN_URL,
        {
            "grant_type": "authorization_code",
            "code": code,
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
            "redirect_uri": redirect_uri,
        },
    )
    return data["access_token"]


def connect_userinfo(access_token):
    _, _, data = _request(CONNECT_USERINFO_URL, headers={"Authorization": f"Bearer {access_token}"})
    return data or {}
