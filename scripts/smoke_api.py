import json
import urllib.request

base = "http://localhost:4000/api/v1"


def req(method: str, path: str, body=None, token=None):
    data = None if body is None else json.dumps(body).encode()
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    with urllib.request.urlopen(r, timeout=10) as res:
        return res.status, json.loads(res.read().decode())


status, health = req("GET", "/health")
print("health", status, health.get("service"))
status, login = req(
    "POST",
    "/auth/login",
    {"email": "user@phonecloner.local", "password": "ChangeMe!User1"},
)
print("login", status, bool(login.get("accessToken")))
token = login["accessToken"]
status, session = req("POST", "/migrations", {}, token)
print("session", status, session.get("id", "")[:8])
sid = session["id"]
status, code = req("POST", f"/migrations/{sid}/source-code", {}, token)
print("source-code", status, code.get("pairingCode"))
status, join = req("POST", f"/migrations/{sid}/join-token", {}, token)
print("join-token", status, bool(join.get("token")))
